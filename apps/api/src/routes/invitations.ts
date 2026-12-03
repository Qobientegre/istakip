import { and, desc, eq, isNull, ne } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import { hashToken, newToken, normalizeEmail } from "../auth/tokens.js";
import { invitations, roles, users } from "../db/schema.js";
import { inviteEmail } from "../mail/mailer.js";
import { can, ensure, HttpError, isAdmin, type AuthContext } from "../services/access.js";
import { audit } from "../services/audit.js";
import { assertCanAssignRole } from "../services/roles.js";
import { getSettings } from "../services/settings.js";
import { activeDepartment, uuidParam } from "./helpers.js";

const createBody = z.object({
  email: z.string().trim().email(),
  fullName: z.string().trim().min(2).max(120),
  roleKey: z.string().min(1),
  departmentId: z.string().regex(uuidParam).nullable().optional(),
});

type InvitationRow = typeof invitations.$inferSelect;

function status(row: InvitationRow) {
  if (row.acceptedAt) return "accepted";
  if (row.revokedAt) return "revoked";
  if (row.expiresAt < new Date()) return "expired";
  return "pending";
}

const maskEmail = (email: string) => email.replace(/^(.{2})[^@]*(@.*)$/, (_, a: string, b: string) => `${a}***${b}`);

export async function invitationRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db, config } = deps;

  async function issue(auth: AuthContext, row: Omit<InvitationRow, "id" | "tokenHash" | "expiresAt" | "createdAt" | "acceptedAt" | "acceptedUserId" | "revokedAt" | "revokedBy">, roleName: string) {
    const settings = await getSettings(db);
    const token = newToken();
    const expiresAt = new Date(Date.now() + (settings["invite.ttlHours"] as number) * 3_600_000);
    const [created] = await db.insert(invitations).values({ ...row, tokenHash: hashToken(token), expiresAt }).returning();
    const link = `${config.PUBLIC_URL.replace(/\/$/, "")}/davet/${token}`;
    try {
      await deps.mailer.send({ to: row.email, ...inviteEmail({ fullName: row.fullName, inviterName: auth.user.fullName, roleName, link, expiresAt }) });
    } catch (error) {
      await db.update(invitations).set({ revokedAt: new Date() }).where(eq(invitations.id, created!.id));
      app.log.error(error);
      throw new HttpError(502, "Davet e-postası gönderilemedi. Gmail ayarlarını kontrol edin.");
    }
    return { invitation: created!, link };
  }

  const present = (row: InvitationRow, roleName: Map<string, string>) => ({
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    roleKey: row.roleKey,
    roleName: roleName.get(row.roleKey) ?? row.roleKey,
    departmentId: row.departmentId,
    status: status(row),
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    invitedBy: row.invitedBy,
  });

  const roleNames = async () => new Map((await db.select().from(roles)).map(r => [r.key, r.name]));

  app.get("/invitations", async request => {
    const auth = ensure(request.auth, "users.invite");
    const rows = await db.select().from(invitations)
      .where(can(auth, "admins.manage") ? undefined : ne(invitations.roleKey, "admin"))
      .orderBy(desc(invitations.createdAt)).limit(500);
    const names = await roleNames();
    return { invitations: rows.map(r => present(r, names)) };
  });

  app.post("/invitations", async request => {
    const auth = ensure(request.auth, "users.invite");
    const body = parse(createBody, request.body);
    const email = normalizeEmail(body.email);
    const role = await assertCanAssignRole(db, auth, body.roleKey);
    const dept = await activeDepartment(db, body.departmentId);
    if (dept === undefined) throw new HttpError(400, "Bölüm bulunamadı.");
    if (!isAdmin(auth) && auth.grants.get("users.view") === "department" && dept?.id !== auth.user.departmentId) {
      throw new HttpError(403, "Yalnızca kendi kısmınıza davet gönderebilirsiniz.");
    }
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (existing) throw new HttpError(409, "Bu e-posta adresiyle zaten bir kullanıcı var.");
    // Aynı adrese bekleyen eski davetleri geçersiz kıl.
    await db.update(invitations).set({ revokedAt: new Date(), revokedBy: auth.user.id })
      .where(and(eq(invitations.email, email), isNull(invitations.acceptedAt), isNull(invitations.revokedAt)));
    const { invitation, link } = await issue(auth, {
      email, fullName: body.fullName, roleKey: role.key, departmentId: dept?.id ?? null, invitedBy: auth.user.id,
    }, role.name);
    await audit(db, { actorId: auth.user.id, action: "invitation.created", targetType: "invitation", targetId: invitation.id,
      departmentId: invitation.departmentId, adminOnly: role.key === "admin", details: { email, roleKey: role.key } });
    return { invitation: present(invitation, await roleNames()), ...(deps.exposeInviteLinks ? { link } : {}) };
  });

  async function loadManageable(auth: AuthContext, id: string) {
    if (!uuidParam.test(id)) throw new HttpError(404, "Davet bulunamadı.");
    const [row] = await db.select().from(invitations).where(eq(invitations.id, id));
    if (!row || (row.roleKey === "admin" && !can(auth, "admins.manage"))) throw new HttpError(404, "Davet bulunamadı.");
    if (row.acceptedAt) throw new HttpError(409, "Bu davet zaten kabul edildi.");
    return row;
  }

  app.post<{ Params: { id: string } }>("/invitations/:id/revoke", async request => {
    const auth = ensure(request.auth, "users.invite");
    const row = await loadManageable(auth, request.params.id);
    await db.update(invitations).set({ revokedAt: new Date(), revokedBy: auth.user.id }).where(eq(invitations.id, row.id));
    await audit(db, { actorId: auth.user.id, action: "invitation.revoked", targetType: "invitation", targetId: row.id,
      departmentId: row.departmentId, adminOnly: row.roleKey === "admin", details: { email: row.email } });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/invitations/:id/resend", async request => {
    const auth = ensure(request.auth, "users.invite");
    const row = await loadManageable(auth, request.params.id);
    const role = await assertCanAssignRole(db, auth, row.roleKey);
    await db.update(invitations).set({ revokedAt: new Date(), revokedBy: auth.user.id }).where(eq(invitations.id, row.id));
    const { invitation, link } = await issue(auth, {
      email: row.email, fullName: row.fullName, roleKey: row.roleKey, departmentId: row.departmentId, invitedBy: auth.user.id,
    }, role.name);
    await audit(db, { actorId: auth.user.id, action: "invitation.resent", targetType: "invitation", targetId: invitation.id,
      departmentId: row.departmentId, adminOnly: row.roleKey === "admin", details: { email: row.email, previousId: row.id } });
    return { invitation: present(invitation, await roleNames()), ...(deps.exposeInviteLinks ? { link } : {}) };
  });

  /** Herkese açık: davet sayfasının, giriş öncesi kime ve hangi rolle davet edildiğini göstermesi için. */
  app.get<{ Params: { token: string } }>("/invitations/lookup/:token", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async request => {
    const [row] = await db.select().from(invitations).where(eq(invitations.tokenHash, hashToken(request.params.token)));
    if (!row) throw new HttpError(404, "Davet bulunamadı.");
    const names = await roleNames();
    return { fullName: row.fullName, email: maskEmail(row.email), roleName: names.get(row.roleKey) ?? row.roleKey, status: status(row) };
  });
}
