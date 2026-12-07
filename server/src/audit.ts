import type { Prisma } from '@prisma/client';
import { prisma } from './db';

/** Append-only activity log. Failures are logged, never block the main action. */
export async function audit(
  orgId: string,
  actorId: string | null,
  action: string,
  details: Prisma.InputJsonValue = {},
) {
  try {
    await prisma.auditLog.create({ data: { orgId, actorId, action, details } });
  } catch (err) {
    console.error('Failed to write audit log', err);
  }
}
