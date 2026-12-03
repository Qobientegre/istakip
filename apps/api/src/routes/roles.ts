import { permissionByKey, PERMISSIONS, SCOPES } from "@istakip/shared";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import { rolePermissions, roles } from "../db/schema.js";
import { can, ensure, HttpError } from "../services/access.js";
import { audit } from "../services/audit.js";
import { getRole } from "./helpers.js";

const createBody = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/, "Küçük harf, rakam ve _ kullanın."),
  name: z.string().trim().min(2).max(60),
  rank: z.number().int().min(1).max(99),
  description: z.string().trim().max(300).default(""),
});

const patchBody = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  rank: z.number().int().min(1).max(99).optional(),
  description: z.string().trim().max(300).optional(),
});

const grantsBody = z.object({
  grants: z.array(z.object({ permission: z.string(), scope: z.enum(SCOPES).nullable() })),
});

export async function roleRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db } = deps;

  app.get("/permissions", async request => {
    ensure(request.auth);
    return { permissions: PERMISSIONS };
  });

  /** Herkes rol adlarını görür; yetki tablosunu yalnızca Admin görür. Yöneticiye Admin rolü listelenmez. */
  app.get("/roles", async request => {
    const auth = ensure(request.auth);
    const rows = await db.select().from(roles).orderBy(asc(roles.rank));
    const withGrants = can(auth, "rules.manage");
    const grants = withGrants ? await db.select().from(rolePermissions) : [];
    return {
      roles: rows
        .filter(r => can(auth, "admins.manage") || r.key !== "admin")
        .reverse()
        .map(r => ({
          key: r.key, name: r.name, rank: r.rank, description: r.description, isSystem: r.isSystem,
          ...(withGrants ? { grants: grants.filter(g => g.roleKey === r.key).map(g => ({ permission: g.permission, scope: g.scope })) } : {}),
        })),
    };
  });

  app.post("/roles", async request => {
    const auth = ensure(request.auth, "rules.manage");
    const body = parse(createBody, request.body);
    if (await getRole(db, body.key)) throw new HttpError(409, "Bu anahtarla bir rol zaten var.");
    await db.insert(roles).values({ ...body, isSystem: false });
    await audit(db, { actorId: auth.user.id, action: "role.created", targetType: "role", targetId: body.key, adminOnly: true, details: body });
    return { ok: true };
  });

  app.patch<{ Params: { key: string } }>("/roles/:key", async request => {
    const auth = ensure(request.auth, "rules.manage");
    const body = parse(patchBody, request.body);
    const role = await getRole(db, request.params.key);
    if (!role) throw new HttpError(404, "Rol bulunamadı.");
    if (role.key === "admin" && body.rank !== undefined) throw new HttpError(400, "Admin rolünün rütbesi değiştirilemez.");
    await db.update(roles).set(body).where(eq(roles.key, role.key));
    await audit(db, { actorId: auth.user.id, action: "role.updated", targetType: "role", targetId: role.key, adminOnly: true, details: { before: { name: role.name, rank: role.rank, description: role.description }, after: body } });
    return { ok: true };
  });

  /** Bir rolün yetki tablosunu (kuralları) tümüyle değiştirir. */
  app.put<{ Params: { key: string } }>("/roles/:key/permissions", async request => {
    const auth = ensure(request.auth, "rules.manage");
    const { grants } = parse(grantsBody, request.body);
    const role = await getRole(db, request.params.key);
    if (!role) throw new HttpError(404, "Rol bulunamadı.");
    if (role.key === "admin") throw new HttpError(400, "Admin her zaman tüm yetkilere sahiptir; değiştirilemez.");
    const seen = new Set<string>();
    for (const g of grants) {
      const def = permissionByKey.get(g.permission);
      if (!def) throw new HttpError(400, `Bilinmeyen yetki: ${g.permission}`);
      if (def.adminOnly) throw new HttpError(400, `"${def.label}" yalnızca Admin'e aittir.`);
      if (def.scoped && !g.scope) throw new HttpError(400, `"${def.label}" için kapsam seçin.`);
      if (!def.scoped && g.scope) throw new HttpError(400, `"${def.label}" kapsam almaz.`);
      if (seen.has(g.permission)) throw new HttpError(400, `Yinelenen yetki: ${g.permission}`);
      seen.add(g.permission);
    }
    const before = await db.select().from(rolePermissions).where(eq(rolePermissions.roleKey, role.key));
    await db.transaction(async tx => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleKey, role.key));
      if (grants.length) await tx.insert(rolePermissions).values(grants.map(g => ({ roleKey: role.key, ...g })));
    });
    await audit(db, { actorId: auth.user.id, action: "role.permissions_changed", targetType: "role", targetId: role.key, adminOnly: true,
      details: { before: before.map(g => ({ permission: g.permission, scope: g.scope })), after: grants } });
    return { ok: true };
  });
}
