import { buildApp } from "../src/app.js";
import type { GoogleVerifier } from "../src/auth/google.js";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/client.js";
import { seed } from "../src/db/seed.js";
import type { MailMessage } from "../src/mail/mailer.js";

/** Test belirteci: "google:<email>" → o e-posta için doğrulanmış kimlik. "google-unverified:<email>" doğrulanmamış. */
const fakeGoogle: GoogleVerifier = {
  async verify(token) {
    const [kind, email] = token.split(":");
    if (!email || !kind?.startsWith("google")) throw new Error("bad token");
    return { sub: `sub-${email}`, email, emailVerified: kind === "google", name: email.split("@")[0] };
  },
};

export async function setup() {
  const config = loadConfig({ NODE_ENV: "test", PUBLIC_URL: "https://istakip.test", BOOTSTRAP_ADMIN_EMAIL: "admin@gmail.com" } as NodeJS.ProcessEnv);
  const { db, close } = await openDatabase({ pgliteDir: null });
  await seed(db);
  const mails: MailMessage[] = [];
  const app = await buildApp({ db, config, google: fakeGoogle, mailer: { send: async m => { mails.push(m); } }, exposeInviteLinks: false });

  /** Google ile giriş yapar ve Bearer belirteci döndürür. */
  async function login(email: string, inviteToken?: string) {
    const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: `google:${email}`, inviteToken, client: "mobile" } });
    if (res.statusCode !== 200) throw new Error(`login ${email}: ${res.statusCode} ${res.body}`);
    return res.json().token as string;
  }

  function api(token: string | undefined) {
    const call = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: unknown) =>
      app.inject({ method, url: `/api${url}`, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return {
      get: (url: string) => call("GET", url),
      post: (url: string, payload?: unknown) => call("POST", url, payload ?? {}),
      patch: (url: string, payload: unknown) => call("PATCH", url, payload),
      put: (url: string, payload: unknown) => call("PUT", url, payload),
      del: (url: string) => call("DELETE", url),
    };
  }

  const lastInviteToken = () => {
    const text = mails.at(-1)?.text ?? "";
    return text.match(/\/davet\/([A-Za-z0-9_-]+)/)?.[1];
  };

  /** Davet gönderip kabul ettirir; yeni kullanıcının belirtecini döndürür. */
  async function invite(by: string, email: string, roleKey: string, departmentId?: string) {
    const res = await api(by).post("/invitations", { email, fullName: email.split("@")[0], roleKey, departmentId });
    if (res.statusCode !== 200) throw new Error(`invite ${email}: ${res.statusCode} ${res.body}`);
    return login(email, lastInviteToken());
  }

  return { app, db, mails, login, api, invite, lastInviteToken, close: async () => { await app.close(); await close(); } };
}
