import { and, desc, eq, or, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppDeps } from "../app.js";
import { auditLog, users } from "../db/schema.js";
import { can, ensure, scopeOf } from "../services/access.js";

export async function auditRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db } = deps;

  app.get<{ Querystring: { limit?: string } }>("/audit", async request => {
    const auth = ensure(request.auth, "audit.view");
    const limit = Math.min(Math.max(Number(request.query.limit) || 100, 1), 500);
    const scope = scopeOf(auth, "audit.view");
    const conditions: (SQL | undefined)[] = [];
    if (!can(auth, "rules.manage")) conditions.push(eq(auditLog.adminOnly, false));
    if (scope === "department") {
      conditions.push(auth.user.departmentId ? eq(auditLog.departmentId, auth.user.departmentId) : eq(auditLog.actorId, auth.user.id));
    } else if (scope === "own") {
      conditions.push(or(eq(auditLog.actorId, auth.user.id), eq(auditLog.targetId, auth.user.id)));
    }
    const rows = await db.select({ entry: auditLog, actorName: users.fullName })
      .from(auditLog).leftJoin(users, eq(users.id, auditLog.actorId))
      .where(and(...conditions)).orderBy(desc(auditLog.at)).limit(limit);
    return {
      entries: rows.map(({ entry, actorName }) => ({
        id: entry.id, at: entry.at.toISOString(), actorId: entry.actorId, actorName, action: entry.action,
        targetType: entry.targetType, targetId: entry.targetId, details: entry.details,
      })),
    };
  });
}
