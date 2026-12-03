import type { Grant, Scope } from "@istakip/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { rolePermissions, roles, users } from "../db/schema.js";

export type UserRow = typeof users.$inferSelect;

export interface AuthContext {
  user: UserRow;
  roleRank: number;
  roleName: string;
  grants: Map<string, Scope | null>;
  sessionId: string;
}

export async function loadGrants(db: Db, roleKey: string): Promise<Grant[]> {
  const rows = await db.select().from(rolePermissions).where(eq(rolePermissions.roleKey, roleKey));
  return rows.map(r => ({ permission: r.permission, scope: (r.scope as Scope | null) ?? null }));
}

export async function buildAuthContext(db: Db, user: UserRow, sessionId: string): Promise<AuthContext> {
  const [role] = await db.select().from(roles).where(eq(roles.key, user.roleKey));
  const grants = await loadGrants(db, user.roleKey);
  return {
    user,
    sessionId,
    roleRank: role?.rank ?? 0,
    roleName: role?.name ?? user.roleKey,
    grants: new Map(grants.map(g => [g.permission, g.scope])),
  };
}

export const can = (auth: AuthContext, permission: string) => auth.grants.has(permission);
export const scopeOf = (auth: AuthContext, permission: string): Scope | null | undefined => auth.grants.get(permission);
export const isAdmin = (auth: AuthContext) => auth.user.roleKey === "admin";

export class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

export function ensure(auth: AuthContext | undefined, permission?: string): AuthContext {
  if (!auth) throw new HttpError(401, "Giriş yapmanız gerekiyor.");
  if (permission && !can(auth, permission)) throw new HttpError(403, "Bu işlem için yetkiniz yok.");
  return auth;
}
