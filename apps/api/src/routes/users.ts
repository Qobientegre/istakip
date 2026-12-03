import { and, asc, eq, ne, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import { sessions, users } from "../db/schema.js";
import { can, ensure, HttpError, isAdmin, scopeOf, type AuthContext } from "../services/access.js";
import { audit } from "../services/audit.js";
import { assertCanAssignRole } from "../services/roles.js";
import { activeDepartment, getRole, toPublicUsers, uuidParam } from "./helpers.js";

const patchBody = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  roleKey: z.string().min(1).optional(),
  departmentId: z.string().regex(uuidParam).nullable().optional(),
  active: z.boolean().optional(),
}).refine(b => Object.keys(b).length > 0, "Değişiklik yok.");

/** "users.view" kapsamına göre görülebilen kullanıcılar. Admin olmayanlar Admin hesaplarını hiç görmez. */
export function visibleUsersFilter(auth: AuthContext): SQL | undefined | null {
  const scope = scopeOf(auth, "users.view");
  const hideAdmins = can(auth, "admins.manage") ? undefined : ne(users.roleKey, "admin");
  if (scope === "all") return hideAdmins;
  if (scope === "department") {
    return auth.user.departmentId ? and(hideAdmins, eq(users.departmentId, auth.user.departmentId)) : eq(users.id, auth.user.id);
  }
  if (scope === "own") return eq(users.id, auth.user.id);
  return null;
}

export async function userRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db } = deps;

  app.get("/users", async request => {
    const auth = ensure(request.auth, "users.view");
    const filter = visibleUsersFilter(auth);
    if (filter === null) throw new HttpError(403, "Bu işlem için yetkiniz yok.");
    const rows = await db.select().from(users).where(filter).orderBy(asc(users.fullName));
    return { users: await toPublicUsers(db, rows) };
  });

  app.patch<{ Params: { id: string } }>("/users/:id", async request => {
    const auth = ensure(request.auth, "users.manage");
    const body = parse(patchBody, request.body);
    if (!uuidParam.test(request.params.id)) throw new HttpError(404, "Kullanıcı bulunamadı.");
    const filter = visibleUsersFilter(auth);
    const [target] = filter === null ? [] : await db.select().from(users).where(and(eq(users.id, request.params.id), filter));
    if (!target) throw new HttpError(404, "Kullanıcı bulunamadı.");
    if (target.id === auth.user.id && (body.roleKey !== undefined || body.active !== undefined)) {
      throw new HttpError(403, "Kendi rolünüzü veya durumunuzu değiştiremezsiniz.");
    }
    const targetRole = await getRole(db, target.roleKey);
    if (target.id !== auth.user.id) {
      if (target.roleKey === "admin" && !can(auth, "admins.manage")) throw new HttpError(404, "Kullanıcı bulunamadı.");
      if (!isAdmin(auth) && (targetRole?.rank ?? 0) >= auth.roleRank) throw new HttpError(403, "Bu kullanıcıyı yönetme yetkiniz yok.");
    }
    const changes: Partial<typeof users.$inferInsert> = {};
    if (body.fullName !== undefined) changes.fullName = body.fullName;
    if (body.roleKey !== undefined && body.roleKey !== target.roleKey) {
      await assertCanAssignRole(db, auth, body.roleKey);
      if (target.roleKey === "admin") {
        const admins = await db.select({ id: users.id }).from(users).where(and(eq(users.roleKey, "admin"), eq(users.active, true)));
        if (admins.length <= 1) throw new HttpError(409, "Sistemde en az bir aktif Admin kalmalı.");
      }
      changes.roleKey = body.roleKey;
    }
    if (body.departmentId !== undefined) {
      const dept = await activeDepartment(db, body.departmentId);
      if (dept === undefined) throw new HttpError(400, "Bölüm bulunamadı.");
      changes.departmentId = dept?.id ?? null;
    }
    if (body.active !== undefined) changes.active = body.active;
    if (!Object.keys(changes).length) return { user: (await toPublicUsers(db, [target]))[0] };

    const [updated] = await db.update(users).set(changes).where(eq(users.id, target.id)).returning();
    if (changes.active === false || changes.roleKey) {
      // Pasifleştirilen veya rolü değişen kullanıcının açık oturumlarını kapat.
      await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, target.id));
    }
    const before = Object.fromEntries(Object.keys(changes).map(k => [k, target[k as keyof typeof target]]));
    await audit(db, { actorId: auth.user.id, action: "user.updated", targetType: "user", targetId: target.id,
      departmentId: updated!.departmentId, adminOnly: target.roleKey === "admin" || changes.roleKey === "admin",
      details: { before, after: changes } });
    return { user: (await toPublicUsers(db, [updated!]))[0] };
  });
}
