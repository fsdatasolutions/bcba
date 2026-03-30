import Anthropic from '@anthropic-ai/sdk';
import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { contextAssemblyService } from './ContextAssemblyService';
import { promptTemplateService } from './PromptTemplateService';
import { auditService } from './AuditService';
import { ApiError } from '../utils/ApiError';
import { AIModule } from '@bcba/shared';

const MODEL = 'claude-sonnet-4-20250514';
const MAX_TOKENS = 2000;

let _anthropic: Anthropic | null = null;
function getAnthropic(): Anthropic {
  if (!_anthropic) _anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _anthropic;
}

export interface ChatParams {
  clientId: string;
  accountId: string;
  userId: string;
  sessionId: string;
  query: string;
  module: AIModule;
}

export interface SessionDto {
  id: string;
  clientId: string;
  accountId: string;
  userId: string;
  title: string;
  module: string;
  createdAt: string;
  updatedAt: string;
}

export class AIService {
  async createSession(clientId: string, accountId: string, userId: string, module: AIModule): Promise<SessionDto> {
    // SCOPE: account_id enforced
    const client = await prisma.client.findFirst({
      where: { id: clientId, accountId }, // SCOPE: account_id enforced
    });
    if (!client) throw ApiError.notFound('Client not found');

    const session = await prisma.session.create({
      data: {
        id: uuidv4(),
        clientId,
        accountId,
        userId,
        module,
        title: `${module.replace(/_/g, ' ')} — ${new Date().toLocaleDateString()}`,
      },
    });

    return this.toSessionDto(session);
  }

  async listSessions(clientId: string, accountId: string): Promise<SessionDto[]> {
    // SCOPE: account_id enforced
    const sessions = await prisma.session.findMany({
      where: { clientId, accountId }, // SCOPE: account_id enforced
      orderBy: { updatedAt: 'desc' },
    });
    return sessions.map(this.toSessionDto);
  }

  async streamChat(params: ChatParams, res: Response): Promise<void> {
    const { clientId, accountId, userId, sessionId, query, module } = params;

    // SCOPE: account_id enforced
    const session = await prisma.session.findFirst({
      where: { id: sessionId, clientId, accountId }, // SCOPE: account_id enforced
    });
    if (!session) throw ApiError.notFound('Session not found');

    // Load conversation history
    const messages = await prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });

    const conversationHistory = messages.map((m: { role: string; content: string }) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    // Assemble full clinical context
    const context = await contextAssemblyService.assembleContext(clientId, accountId, query);

    // Build prompt via template service
    const { systemPrompt, userMessage } = promptTemplateService.buildPrompt(
      module,
      query,
      context,
      conversationHistory
    );

    // Persist user message — content is NOT logged to application logs
    await prisma.message.create({
      data: { id: uuidv4(), sessionId, role: 'user', content: query },
    });

    // SSE setup
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let fullResponse = '';
    let promptTokens = 0;
    let completionTokens = 0;

    try {
      const anthropicMessages: Anthropic.MessageParam[] = [
        ...conversationHistory.map((m: { role: 'user' | 'assistant'; content: string }) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user' as const, content: userMessage },
      ];

      const stream = await getAnthropic().messages.stream({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: anthropicMessages,
      });

      for await (const chunk of stream) {
        if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
          const text = chunk.delta.text;
          fullResponse += text;
          res.write(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`);
        }
        if (chunk.type === 'message_start' && chunk.message.usage) {
          promptTokens = chunk.message.usage.input_tokens;
        }
        if (chunk.type === 'message_delta' && chunk.usage) {
          completionTokens = chunk.usage.output_tokens;
        }
      }

      // Persist assistant response
      await prisma.message.create({
        data: { id: uuidv4(), sessionId, role: 'assistant', content: fullResponse },
      });

      await prisma.session.update({
        where: { id: sessionId },
        data: { updatedAt: new Date() },
      });

      // Audit — NO prompt content stored, only token metadata
      await auditService.log({
        accountId,
        userId,
        clientId,
        eventType: 'ai_request',
        module,
        metadata: {
          model: MODEL,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          sessionId,
        },
      });

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    } catch (err) {
      const message = (err as Error).message;
      res.write(`data: ${JSON.stringify({ type: 'error', message })}\n\n`);
    } finally {
      res.end();
    }
  }

  private toSessionDto(s: {
    id: string; clientId: string; accountId: string; userId: string;
    title: string; module: string; createdAt: Date; updatedAt: Date;
  }): SessionDto {
    return {
      id: s.id, clientId: s.clientId, accountId: s.accountId,
      userId: s.userId, title: s.title, module: s.module,
      createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
    };
  }
}

export const aiService = new AIService();
