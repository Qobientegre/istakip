import type { PublicUser } from "@istakip/shared";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { departments, roles, users } from "../db/schema.js";

type UserRow = typeof users.$inferSelect;

/** Kullanıcı satırlarını rol ve bölüm adlarıyla birlikte API biçimine çevirir. */
export async function toPublicUsers(db: Db, rows: UserRow[]): Promise<PublicUser[]> {
  if (!rows.length) return [];
  const roleRows = await db.select().from(roles);
  const deptIds = [...new Set(rows.map(r => r.departmentId).filter((x): x is string => !!x))];
  const deptRows = deptIds.length ? await db.select().from(departments).where(inArray(departments.id, deptIds)) : [];
  const roleName = new Map(roleRows.map(r => [r.key, r.name]));
  const deptName = new Map(deptRows.map(d => [d.id, d.name]));
  return rows.map(r => ({
    id: r.id,
    email: r.email,
    fullName: r.fullName,
    roleKey: r.roleKey,
    roleName: roleName.get(r.roleKey) ?? r.roleKey,
    departmentId: r.departmentId,
    departmentName: r.departmentId ? deptName.get(r.departmentId) ?? null : null,
    active: r.active,
    createdAt: r.createdAt.toISOString(),
    lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
  }));
}

export async function getRole(db: Db, key: string) {
  const [role] = await db.select().from(roles).where(eq(roles.key, key));
  return role;
}

export async function activeDepartment(db: Db, id: string | null | undefined) {
  if (!id) return null;
  const [dept] = await db.select().from(departments).where(eq(departments.id, id));
  return dept && !dept.deletedAt ? dept : undefined;
}

export const uuidParam = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
