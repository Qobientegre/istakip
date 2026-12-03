import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import { departments } from "../db/schema.js";
import { ensure, HttpError } from "../services/access.js";
import { audit } from "../services/audit.js";
import { uuidParam } from "./helpers.js";

const body = z.object({ name: z.string().trim().min(2).max(80) });

export async function departmentRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db } = deps;

  const assertUnique = async (name: string, exceptId?: string) => {
    const [dup] = await db.select({ id: departments.id }).from(departments)
      .where(and(isNull(departments.deletedAt), sql`lower(${departments.name}) = lower(${name})`));
    if (dup && dup.id !== exceptId) throw new HttpError(409, "Bu isimde bir bölüm zaten var.");
  };

  const load = async (id: string) => {
    if (!uuidParam.test(id)) throw new HttpError(404, "Bölüm bulunamadı.");
    const [row] = await db.select().from(departments).where(eq(departments.id, id));
    if (!row) throw new HttpError(404, "Bölüm bulunamadı.");
    return row;
  };

  app.get("/departments", async request => {
    ensure(request.auth);
    const rows = await db.select({ id: departments.id, name: departments.name }).from(departments)
      .where(isNull(departments.deletedAt)).orderBy(asc(departments.name));
    return { departments: rows };
  });

  app.post("/departments", async request => {
    const auth = ensure(request.auth, "departments.manage");
    const { name } = parse(body, request.body);
    await assertUnique(name);
    const [row] = await db.insert(departments).values({ name }).returning();
    await audit(db, { actorId: auth.user.id, action: "department.created", targetType: "department", targetId: row!.id, departmentId: row!.id, details: { name } });
    return { department: { id: row!.id, name: row!.name } };
  });

  app.patch<{ Params: { id: string } }>("/departments/:id", async request => {
    const auth = ensure(request.auth, "departments.manage");
    const { name } = parse(body, request.body);
    const row = await load(request.params.id);
    if (row.deletedAt) throw new HttpError(404, "Bölüm bulunamadı.");
    await assertUnique(name, row.id);
    await db.update(departments).set({ name }).where(eq(departments.id, row.id));
    await audit(db, { actorId: auth.user.id, action: "department.renamed", targetType: "department", targetId: row.id, departmentId: row.id, details: { before: row.name, after: name } });
    return { department: { id: row.id, name } };
  });

  /** Silme: kayıt korunur, yalnızca gizlenir. Admin "Silinenler" alanında görür ve geri getirebilir. */
  app.delete<{ Params: { id: string } }>("/departments/:id", async request => {
    const auth = ensure(request.auth, "departments.manage");
    const row = await load(request.params.id);
    if (row.deletedAt) throw new HttpError(404, "Bölüm bulunamadı.");
    await db.update(departments).set({ deletedAt: new Date(), deletedBy: auth.user.id }).where(eq(departments.id, row.id));
    await audit(db, { actorId: auth.user.id, action: "department.deleted", targetType: "department", targetId: row.id, departmentId: row.id, details: { name: row.name } });
    return { ok: true };
  });

  app.get("/deleted/departments", async request => {
    ensure(request.auth, "deleted.view");
    const rows = await db.select().from(departments).where(isNotNull(departments.deletedAt)).orderBy(asc(departments.name));
    return { departments: rows.map(r => ({ id: r.id, name: r.name, deletedAt: r.deletedAt!.toISOString(), deletedBy: r.deletedBy })) };
  });

  app.post<{ Params: { id: string } }>("/deleted/departments/:id/restore", async request => {
    const auth = ensure(request.auth, "deleted.view");
    const row = await load(request.params.id);
    if (!row.deletedAt) throw new HttpError(409, "Bölüm silinmemiş.");
    await assertUnique(row.name);
    await db.update(departments).set({ deletedAt: null, deletedBy: null }).where(eq(departments.id, row.id));
    await audit(db, { actorId: auth.user.id, action: "department.restored", targetType: "department", targetId: row.id, adminOnly: true, details: { name: row.name } });
    return { ok: true };
  });
}
