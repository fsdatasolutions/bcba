import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';
import { prisma } from '../lib/prisma';
import { UserRole } from '@bcba/shared';
import { ApiError } from '../utils/ApiError';
import { decrypt } from '../utils/encryption';

const router = Router();

// All admin routes require auth + ADMIN role
router.use(requireAuth);
router.use(requireRole([UserRole.ADMIN]));

// ─── GET /admin/audit ────────────────────────────────────────────────────────
// Filterable audit log — never returns prompt content
const auditQuerySchema = z.object({
  eventType: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.get('/audit', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = auditQuerySchema.parse(req.query);
    const { accountId } = req.user!;
    const skip = (query.page - 1) * query.limit;

    const where = {
      accountId, // SCOPE: account_id enforced
      ...(query.eventType ? { eventType: query.eventType } : {}),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
              ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
            },
          }
        : {}),
    };

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          userId: true,
          clientId: true,
          eventType: true,
          module: true,
          // metadata returned but prompt content is never stored there — safe
          metadata: true,
          createdAt: true,
          // accountId intentionally omitted from response (redundant, scoped)
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      logs,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /admin/settings ─────────────────────────────────────────────────────
router.get('/settings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;

    // SCOPE: account_id enforced
    const account = await prisma.account.findUnique({
      where: { id: accountId }, // SCOPE: account_id enforced
      select: {
        id: true,
        name: true,
        baaSignedAt: true,
        dataRegion: true,
        subscriptionTier: true,
        createdAt: true,
      },
    });

    if (!account) throw ApiError.notFound('Account not found');

    // SCOPE: account_id enforced
    const users = await prisma.user.findMany({
      where: { accountId }, // SCOPE: account_id enforced
      select: {
        id: true,
        displayName: true,
        email: true,
        role: true,
        mfaEnabled: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    // Decrypt emails for admin display
    const usersWithEmail = users.map((u: {
      id: string; displayName: string; email: string;
      role: string; mfaEnabled: boolean; createdAt: Date;
    }) => ({
      ...u,
      email: (() => {
        try { return decrypt(u.email); } catch { return '[encrypted]'; }
      })(),
    }));

    res.json({
      account: {
        ...account,
        baaSignedAt: account.baaSignedAt?.toISOString() ?? null,
        createdAt: account.createdAt.toISOString(),
      },
      users: usersWithEmail,
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /admin/settings/baa ────────────────────────────────────────────────
// Toggle BAA signed — sets baa_signed_at = now()
router.post('/settings/baa', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;

    // SCOPE: account_id enforced
    const account = await prisma.account.update({
      where: { id: accountId }, // SCOPE: account_id enforced
      data: { baaSignedAt: new Date() },
      select: { id: true, baaSignedAt: true },
    });

    res.json({
      account: {
        id: account.id,
        baaSignedAt: account.baaSignedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /admin/settings/users/:userId/role ────────────────────────────────
const updateRoleSchema = z.object({
  role: z.nativeEnum(UserRole),
});

router.patch('/settings/users/:userId/role', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId, userId: requestingUserId } = req.user!;
    const { userId } = req.params;
    const { role } = updateRoleSchema.parse(req.body);

    // Cannot demote yourself
    if (userId === requestingUserId) {
      throw ApiError.badRequest('You cannot change your own role', 'SELF_ROLE_CHANGE');
    }

    // SCOPE: account_id enforced — verify target user belongs to same account
    const targetUser = await prisma.user.findFirst({
      where: { id: userId, accountId }, // SCOPE: account_id enforced
    });
    if (!targetUser) throw ApiError.notFound('User not found');

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, displayName: true, role: true },
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
