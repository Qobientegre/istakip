import { and, eq, gt, isNull } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { buildAuthContext } from "../services/access.js";
import { hashToken, newToken } from "./tokens.js";

export const SESSION_COOKIE = "istakip_session";

export async function createSession(db: Db, userId: string, client: "web" | "mobile", ttlDays: number) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);
  const [row] = await db.insert(sessions).values({ tokenHash: hashToken(token), userId, client, expiresAt }).returning();
  return { token, expiresAt, id: row!.id };
}

export function setSessionCookie(reply: FastifyReply, token: string, expiresAt: Date, secure: boolean) {
  reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires: expiresAt });
}

/** Çerezden veya "Authorization: Bearer" başlığından oturumu çözer (mobil uygulama başlığı kullanır). */
export async function authenticate(db: Db, request: FastifyRequest) {
  const header = request.headers.authorization;
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  const token = bearer ?? request.cookies[SESSION_COOKIE];
  if (!token) return;
  const [row] = await db.select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())));
  if (!row || !row.user.active) return;
  request.auth = await buildAuthContext(db, row.user, row.session.id);
  request.authVia = bearer ? "bearer" : "cookie";
}
