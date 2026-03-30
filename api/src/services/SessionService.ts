import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { AIModule } from '@bcba/shared';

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

export interface MessageDto {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

function toSessionDto(s: {
  id: string; clientId: string; accountId: string; userId: string;
  title: string; module: string; createdAt: Date; updatedAt: Date;
}): SessionDto {
  return {
    id: s.id,
    clientId: s.clientId,
    accountId: s.accountId,
    userId: s.userId,
    title: s.title,
    module: s.module,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export class SessionService {
  async createSession(params: {
    clientId: string;
    accountId: string;
    userId: string;
    module: AIModule;
    title?: string;
  }): Promise<SessionDto> {
    // SCOPE: account_id enforced — verify client belongs to account
    const client = await prisma.client.findFirst({
      where: { id: params.clientId, accountId: params.accountId }, // SCOPE: account_id enforced
    });
    if (!client) throw ApiError.notFound('Client not found');

    const session = await prisma.session.create({
      data: {
        id: uuidv4(),
        clientId: params.clientId,
        accountId: params.accountId,
        userId: params.userId,
        module: params.module,
        title: params.title || `${params.module} Session`,
      },
    });

    return toSessionDto(session);
  }

  async listSessions(clientId: string, accountId: string): Promise<SessionDto[]> {
    // SCOPE: account_id enforced
    const sessions = await prisma.session.findMany({
      where: { clientId, accountId }, // SCOPE: account_id enforced
      orderBy: { createdAt: 'desc' },
    });
    return sessions.map(toSessionDto);
  }

  async getSession(sessionId: string, accountId: string): Promise<SessionDto> {
    // SCOPE: account_id enforced
    const session = await prisma.session.findFirst({
      where: { id: sessionId, accountId }, // SCOPE: account_id enforced
    });
    if (!session) throw ApiError.notFound('Session not found');
    return toSessionDto(session);
  }

  async getMessages(sessionId: string, accountId: string, limit = 10): Promise<MessageDto[]> {
    // Verify session belongs to account first
    await this.getSession(sessionId, accountId);

    const messages = await prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    return messages.map((m: { id: string; sessionId: string; role: string; content: string; createdAt: Date }) => ({
      id: m.id,
      sessionId: m.sessionId,
      role: m.role as 'user' | 'assistant',
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async saveMessage(params: {
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
  }): Promise<MessageDto> {
    const message = await prisma.message.create({
      data: {
        id: uuidv4(),
        sessionId: params.sessionId,
        role: params.role,
        content: params.content,
      },
    });

    return {
      id: message.id,
      sessionId: message.sessionId,
      role: message.role as 'user' | 'assistant',
      content: message.content,
      createdAt: message.createdAt.toISOString(),
    };
  }

  async updateSessionTitle(sessionId: string, accountId: string, title: string): Promise<void> {
    await this.getSession(sessionId, accountId);
    await prisma.session.update({
      where: { id: sessionId },
      data: { title },
    });
  }
}

export const sessionService = new SessionService();
