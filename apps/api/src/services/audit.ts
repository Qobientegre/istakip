import type { Db } from "../db/client.js";
import { auditLog } from "../db/schema.js";

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  departmentId?: string | null;
  adminOnly?: boolean;
  details?: Record<string, unknown>;
}

export async function audit(db: Db, entry: AuditEntry) {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    departmentId: entry.departmentId ?? null,
    adminOnly: entry.adminOnly ?? false,
    details: entry.details ?? null,
  });
}
