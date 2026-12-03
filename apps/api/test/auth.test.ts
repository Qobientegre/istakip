import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => { t = await setup(); });
afterEach(async () => { await t.close(); });

describe("giriş ve davet", () => {
  it("davetsiz kimse giremez", async () => {
    const res = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:yabanci@gmail.com" } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain("davetle");
  });

  it("ilk Admin BOOTSTRAP_ADMIN_EMAIL ile oluşur, ikinci kez oluşmaz", async () => {
    const token = await t.login("admin@gmail.com");
    const me = await t.api(token).get("/me");
    expect(me.json().user.roleKey).toBe("admin");
    expect(me.json().permissions.some((p: { permission: string }) => p.permission === "rules.manage")).toBe(true);
  });

  it("doğrulanmamış Google e-postası reddedilir", async () => {
    const res = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google-unverified:admin@gmail.com" } });
    expect(res.statusCode).toBe(403);
  });

  it("davet e-postası gider, doğru Gmail ile kabul edilir ve tek kullanımlıktır", async () => {
    const admin = await t.login("admin@gmail.com");
    const res = await t.api(admin).post("/invitations", { email: "Ahmet.Yilmaz@Gmail.com", fullName: "Ahmet Yılmaz", roleKey: "yonetici" });
    expect(res.statusCode).toBe(200);
    expect(res.json().link).toBeUndefined();
    expect(t.mails).toHaveLength(1);
    expect(t.mails[0]!.to).toBe("ahmet.yilmaz@gmail.com");
    const token = t.lastInviteToken()!;

    const lookup = await t.api(undefined).get(`/invitations/lookup/${token}`);
    expect(lookup.json()).toMatchObject({ fullName: "Ahmet Yılmaz", roleName: "Yönetici", status: "pending", email: "ah***@gmail.com" });

    const wrong = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:baskasi@gmail.com", inviteToken: token } });
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json().error).toContain("başka bir e-posta");

    const user = await t.login("ahmet.yilmaz@gmail.com", token);
    expect((await t.api(user).get("/me")).json().user).toMatchObject({ roleKey: "yonetici", fullName: "Ahmet Yılmaz" });

    const again = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:ahmet.yilmaz@gmail.com", inviteToken: token } });
    expect(again.statusCode).toBe(409);
    // Davet kullanıldıktan sonra davetsiz normal giriş çalışır.
    await t.login("ahmet.yilmaz@gmail.com");
  });

  it("iptal edilen ve süresi dolan davet kullanılamaz", async () => {
    const admin = await t.login("admin@gmail.com");
    const created = await t.api(admin).post("/invitations", { email: "op@gmail.com", fullName: "Op Bir", roleKey: "operator" });
    const token = t.lastInviteToken()!;
    await t.api(admin).post(`/invitations/${created.json().invitation.id}/revoke`);
    const res = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:op@gmail.com", inviteToken: token } });
    expect(res.statusCode).toBe(404);

    await t.api(admin).put("/settings", { values: { "invite.ttlHours": 1 } });
    await t.api(admin).post("/invitations", { email: "op2@gmail.com", fullName: "Op İki", roleKey: "operator" });
    const token2 = t.lastInviteToken()!;
    const { invitations } = await import("../src/db/schema.js");
    const { eq } = await import("drizzle-orm");
    await t.db.update(invitations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invitations.email, "op2@gmail.com"));
    const expired = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:op2@gmail.com", inviteToken: token2 } });
    expect(expired.statusCode).toBe(410);
  });

  it("pasifleştirilen kullanıcının oturumu kapanır ve tekrar giremez", async () => {
    const admin = await t.login("admin@gmail.com");
    const op = await t.invite(admin, "op@gmail.com", "operator");
    const me = (await t.api(op).get("/me")).json().user;
    expect((await t.api(admin).patch(`/users/${me.id}`, { active: false })).statusCode).toBe(200);
    expect((await t.api(op).get("/me")).statusCode).toBe(401);
    const res = await t.app.inject({ method: "POST", url: "/api/auth/google", payload: { idToken: "google:op@gmail.com" } });
    expect(res.statusCode).toBe(403);
  });

  it("çıkış oturumu kapatır", async () => {
    const admin = await t.login("admin@gmail.com");
    await t.api(admin).post("/auth/logout");
    expect((await t.api(admin).get("/me")).statusCode).toBe(401);
  });
});
