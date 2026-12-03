import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { GoogleVerifier } from "./auth/google.js";
import { authenticate, SESSION_COOKIE } from "./auth/session.js";
import type { Config } from "./config.js";
import type { Db } from "./db/client.js";
import type { Mailer } from "./mail/mailer.js";
import { routes } from "./routes/index.js";
import { HttpError, type AuthContext } from "./services/access.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
    authVia?: "cookie" | "bearer";
  }
}

export interface AppDeps {
  db: Db;
  config: Config;
  google: GoogleVerifier;
  mailer: Mailer;
  /** Gerçek e-posta gönderilmiyorsa (geliştirme) davet bağlantısını yanıtta da döndür. */
  exposeInviteLinks: boolean;
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, `Geçersiz veri${issue?.path.length ? ` (${issue.path.join(".")})` : ""}: ${issue?.message ?? ""}`);
  }
  return result.data;
}

export async function buildApp(deps: AppDeps) {
  const app = Fastify({
    logger: deps.config.NODE_ENV === "test" ? false : { level: "info" },
    trustProxy: true,
    bodyLimit: 1_000_000,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://accounts.google.com/gsi/client"],
        frameSrc: ["'self'", "https://accounts.google.com/gsi/"],
        connectSrc: ["'self'", "https://accounts.google.com/gsi/"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style"],
        imgSrc: ["'self'", "data:", "https://*.googleusercontent.com"],
      },
    },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  const publicOrigin = new URL(deps.config.PUBLIC_URL).origin;

  app.addHook("onRequest", async (request: FastifyRequest) => {
    if (!request.url.startsWith("/api/")) return;
    await authenticate(deps.db, request);
    // Çerezle yapılan değişiklik isteklerinde başka sitelerden gelen istekleri reddet (CSRF).
    if (request.authVia === "cookie" && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const origin = request.headers.origin;
      if (origin && origin !== publicOrigin) throw new HttpError(403, "Geçersiz kaynak.");
    }
  });

  app.setErrorHandler((error: Error & { statusCode?: number }, request: FastifyRequest, reply: FastifyReply) => {
    const status = error instanceof HttpError ? error.statusCode : error.statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    reply.status(status).send({ error: status >= 500 ? "Sunucu hatası." : error.message });
  });

  await app.register(routes(deps), { prefix: "/api" });

  const staticDir = deps.config.ADMIN_STATIC_DIR && path.resolve(deps.config.ADMIN_STATIC_DIR);
  if (staticDir && existsSync(staticDir)) {
    await app.register(fastifyStatic, { root: staticDir, wildcard: false });
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api/") || request.method !== "GET") return reply.status(404).send({ error: "Bulunamadı." });
      return reply.sendFile("index.html");
    });
  }

  return app;
}

export { SESSION_COOKIE };
