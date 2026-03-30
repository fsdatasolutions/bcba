import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';
import { aiService } from '../services/AIService';
import { auditService } from '../services/AuditService';
import { AIModule, UserRole } from '@bcba/shared';

const router = Router({ mergeParams: true });

const createSessionSchema = z.object({
  module: z.nativeEnum(AIModule).default(AIModule.CONSULTATION),
  title: z.string().max(200).optional(),
});

const messageSchema = z.object({
  query: z.string().min(1).max(4000),
  module: z.nativeEnum(AIModule).default(AIModule.CONSULTATION),
});

// POST /clients/:id/sessions — VIEWER blocked
router.post(
  '/',
  requireAuth,
  requireRole([UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.CLINICIAN]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { accountId, userId } = req.user!;
      const clientId = req.params.id;
      const body = createSessionSchema.parse(req.body);

      const session = await aiService.createSession(clientId, accountId, userId, body.module);

      await auditService.log({
        accountId, userId, clientId,
        eventType: 'session_created',
        module: 'sessions',
        metadata: { sessionId: session.id, aiModule: body.module },
      });

      res.status(201).json({ session });
    } catch (err) { next(err); }
  }
);

// GET /clients/:id/sessions — all authenticated roles
router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;
    const sessions = await aiService.listSessions(req.params.id, accountId);
    res.json({ sessions });
  } catch (err) { next(err); }
});

// GET /clients/:id/sessions/:sessionId/messages
router.get('/:sessionId/messages', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;
    // Load messages directly — reuse Prisma via AIService session verification
    const session = await aiService.listSessions(req.params.id, accountId);
    const found = session.find(s => s.id === req.params.sessionId);
    if (!found) { res.status(404).json({ error: { message: 'Session not found', code: 'NOT_FOUND' } }); return; }
    // Messages fetched via prisma — import prisma directly here
    const { prisma } = await import('../lib/prisma');
    const messages = await prisma.message.findMany({
      where: { sessionId: req.params.sessionId },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    res.json({ messages: messages.map((m: { id: string; sessionId: string; role: string; content: string; createdAt: Date }) => ({
      id: m.id, sessionId: m.sessionId, role: m.role,
      content: m.content, createdAt: m.createdAt.toISOString(),
    })) });
  } catch (err) { next(err); }
});

// POST /clients/:id/sessions/:sessionId/message — VIEWER blocked, streams SSE
router.post(
  '/:sessionId/message',
  requireAuth,
  requireRole([UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.CLINICIAN]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { accountId, userId } = req.user!;
      const { id: clientId, sessionId } = req.params;
      const body = messageSchema.parse(req.body);

      await aiService.streamChat(
        { clientId, accountId, userId, sessionId, query: body.query, module: body.module },
        res
      );
    } catch (err) {
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ type: 'error', message: 'Stream interrupted' })}\n\n`);
        res.end();
      } else {
        next(err);
      }
    }
  }
);

export default router;
