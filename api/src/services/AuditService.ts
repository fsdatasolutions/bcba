import { prisma } from '../lib/prisma';
import { v4 as uuidv4 } from 'uuid';

export interface AuditEvent {
  accountId: string;
  userId: string;
  clientId?: string;
  eventType: string;
  module?: string;
  metadata?: Record<string, unknown>;
}

export class AuditService {
  // Write only — no update or delete operations ever
  async log(event: AuditEvent): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          id: uuidv4(),
          accountId: event.accountId,
          userId: event.userId,
          clientId: event.clientId ?? null,
          eventType: event.eventType,
          module: event.module ?? null,
          metadata: event.metadata ?? null,
        },
      });
    } catch (err) {
      // Audit failures should not break the main flow, but log the error
      console.error('[AUDIT_ERROR] Failed to write audit log:', (err as Error).message);
    }
  }
}

export const auditService = new AuditService();
