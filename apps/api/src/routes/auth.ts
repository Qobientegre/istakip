import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import type { GoogleIdentity } from "../auth/google.js";
import { createSession, SESSION_COOKIE, setSessionCookie } from "../auth/session.js";
import { hashToken, normalizeEmail } from "../auth/tokens.js";
import { invitations, sessions, users } from "../db/schema.js";
import { ensure, HttpError, loadGrants } from "../services/access.js";
import { audit } from "../services/audit.js";
import { getSettings } from "../services/settings.js";
import { toPublicUsers } from "./helpers.js";

const loginBody = z.object({
  idToken: z.string().min(10),
  inviteToken: z.string().min(10).optional(),
  client: z.enum(["web", "mobile"]).default("web"),
});

const devLoginBody = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  inviteToken: z.string().min(10).optional(),
  client: z.enum(["web", "mobile"]).default("web"),
});

export async function authRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db, config } = deps;
  const secureCookie = config.NODE_ENV === "production";

  /** Davet veya mevcut hesapla girişin ortak mantığı. Hiçbir koşulda davetsiz hesap açılmaz (ilk Admin hariç). */
  async function signIn(identity: GoogleIdentity, inviteToken: string | undefined, client: "web" | "mobile", reply: FastifyReply) {
    if (!identity.emailVerified) throw new HttpError(403, "Google hesabınızın e-posta adresi doğrulanmamış.");
    const email = normalizeEmail(identity.email);
    let [user] = await db.select().from(users).where(eq(users.email, email));

    if (inviteToken) {
      const [invite] = await db.select().from(invitations).where(eq(invitations.tokenHash, hashToken(inviteToken)));
      if (!invite || invite.revokedAt) throw new HttpError(404, "Davet bulunamadı veya iptal edildi.");
      if (invite.acceptedAt) throw new HttpError(409, "Bu davet daha önce kullanıldı.");
      if (invite.expiresAt < new Date()) throw new HttpError(410, "Davetin süresi dolmuş. Yöneticinizden yeni davet isteyin.");
      if (invite.email !== email) throw new HttpError(403, "Bu davet başka bir e-posta adresine gönderildi. Davetin geldiği Gmail hesabıyla giriş yapın.");
      if (user) throw new HttpError(409, "Bu e-posta adresiyle zaten bir hesap var. Doğrudan giriş yapın.");
      user = await db.transaction(async tx => {
        // Aynı davetin iki kez kullanılmasını engelle (yarış durumunda da).
        const accepted = await tx.update(invitations)
          .set({ acceptedAt: new Date() })
          .where(and(eq(invitations.id, invite.id), isNull(invitations.acceptedAt)))
          .returning({ id: invitations.id });
        if (!accepted.length) throw new HttpError(409, "Bu davet daha önce kullanıldı.");
        const [created] = await tx.insert(users).values({
          email,
          googleSub: identity.sub,
          fullName: invite.fullName,
          roleKey: invite.roleKey,
          departmentId: invite.departmentId,
          invitedBy: invite.invitedBy,
        }).returning();
        await tx.update(invitations).set({ acceptedUserId: created!.id }).where(eq(invitations.id, invite.id));
        return created;
      });
      await audit(db, { actorId: user!.id, action: "invitation.accepted", targetType: "user", targetId: user!.id,
        departmentId: invite.departmentId, adminOnly: invite.roleKey === "admin", details: { invitationId: invite.id, roleKey: invite.roleKey } });
    } else if (!user) {
      const bootstrap = config.BOOTSTRAP_ADMIN_EMAIL && normalizeEmail(config.BOOTSTRAP_ADMIN_EMAIL) === email;
      const [existingAdmin] = bootstrap ? await db.select({ id: users.id }).from(users).where(eq(users.roleKey, "admin")).limit(1) : [];
      if (!bootstrap || existingAdmin) throw new HttpError(403, "Bu sisteme yalnızca davetle girilebilir.");
      [user] = await db.insert(users).values({ email, googleSub: identity.sub, fullName: identity.name ?? email, roleKey: "admin" }).returning();
      await audit(db, { actorId: user!.id, action: "admin.bootstrap", targetType: "user", targetId: user!.id, adminOnly: true });
    }

    if (user!.googleSub && user!.googleSub !== identity.sub) throw new HttpError(403, "Bu hesap farklı bir Google hesabına bağlı.");
    if (!user!.active) throw new HttpError(403, "Hesabınız pasif durumda. Yöneticinizle görüşün.");

    await db.update(users).set({ googleSub: identity.sub, lastLoginAt: new Date() }).where(eq(users.id, user!.id));
    const settings = await getSettings(db);
    const session = await createSession(db, user!.id, client, settings["session.ttlDays"] as number);
    await audit(db, { actorId: user!.id, action: "auth.login", targetType: "user", targetId: user!.id,
      departmentId: user!.departmentId, adminOnly: user!.roleKey === "admin", details: { client } });
    if (client === "web") setSessionCookie(reply, session.token, session.expiresAt, secureCookie);
    const [publicUser] = await toPublicUsers(db, [{ ...user!, lastLoginAt: new Date() }]);
    return {
      user: publicUser,
      permissions: await loadGrants(db, user!.roleKey),
      // Mobil uygulama belirteci güvenli depoda saklar ve Authorization başlığıyla gönderir.
      ...(client === "mobile" ? { token: session.token, expiresAt: session.expiresAt.toISOString() } : {}),
    };
  }

  const loginLimit = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  app.get("/config", async () => ({
    googleClientId: config.googleClientIds[0] ?? null,
    devLogin: config.AUTH_DEV_LOGIN,
  }));

  app.post("/auth/google", loginLimit, async (request, reply) => {
    const body = parse(loginBody, request.body);
    let identity: GoogleIdentity;
    try {
      identity = await deps.google.verify(body.idToken);
    } catch {
      throw new HttpError(401, "Google girişi doğrulanamadı.");
    }
    return signIn(identity, body.inviteToken, body.client, reply);
  });

  if (config.AUTH_DEV_LOGIN && config.NODE_ENV !== "production") {
    app.post("/auth/dev", loginLimit, async (request, reply) => {
      const body = parse(devLoginBody, request.body);
      const email = normalizeEmail(body.email);
      return signIn({ sub: `dev:${email}`, email, emailVerified: true, name: body.name }, body.inviteToken, body.client, reply);
    });
  }

  app.post("/auth/logout", async (request, reply) => {
    if (request.auth) {
      await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, request.auth.sessionId));
    }
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/me", async request => {
    const auth = ensure(request.auth);
    const [user] = await toPublicUsers(db, [auth.user]);
    return { user, permissions: [...auth.grants].map(([permission, scope]) => ({ permission, scope })) };
  });
}
