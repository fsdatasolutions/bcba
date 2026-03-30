import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@bcba/shared';
import { ApiError } from '../utils/ApiError';

/**
 * Enforce role-based access control.
 * Usage: router.use(requireRole([UserRole.ADMIN, UserRole.SUPERVISOR]))
 */
export function requireRole(roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(ApiError.forbidden(`This action requires one of: ${roles.join(', ')}`));
      return;
    }
    next();
  };
}

/**
 * Enforce that a CLINICIAN can only access clients they created.
 * ADMIN and SUPERVISOR bypass this check.
 * Must be used after requireAuth and after the clientId is resolved.
 */
export function requireClientAccess(getClientCreatorId: (req: Request) => Promise<string | null>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) { next(ApiError.unauthorized()); return; }

    const { role, userId } = req.user;

    // Admins and supervisors always have access
    if (role === UserRole.ADMIN || role === UserRole.SUPERVISOR) {
      next();
      return;
    }

    // Clinician: must be creator
    if (role === UserRole.CLINICIAN) {
      const creatorId = await getClientCreatorId(req);
      if (creatorId && creatorId !== userId) {
        next(ApiError.forbidden('Clinicians can only access clients they created'));
        return;
      }
      next();
      return;
    }

    // VIEWER: read-only enforced at route level via HTTP method check
    if (role === UserRole.VIEWER) {
      if (req.method !== 'GET') {
        next(ApiError.forbidden('Viewers have read-only access'));
        return;
      }
      next();
      return;
    }

    next(ApiError.forbidden('Access denied'));
  };
}
