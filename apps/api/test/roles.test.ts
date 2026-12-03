import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setup } from "./helpers.js";

let t: Awaited<ReturnType<typeof setup>>;
let admin: string;
let yonetici: string;
let paketleme: string;
let kaynak: string;

beforeEach(async () => {
  t = await setup();
  admin = await t.login("admin@gmail.com");
  paketleme = (await t.api(admin).post("/departments", { name: "Paketleme" })).json().department.id;
  kaynak = (await t.api(admin).post("/departments", { name: "Kaynak Hattı" })).json().department.id;
  yonetici = await t.invite(admin, "yonetici@gmail.com", "yonetici");
});
afterEach(async () => { await t.close(); });

const ids = (res: { json(): { users: { email: string }[] } }) => res.json().users.map(u => u.email).sort();

describe("Admin ve Yönetici sınırları", () => {
  it("Yönetici davet eder ve Kısım Şefi/Operatör atar", async () => {
    await t.invite(yonetici, "sef@gmail.com", "kisim_sefi", paketleme);
    await t.invite(yonetici, "op@gmail.com", "operator", paketleme);
  });

  it("Yönetici Admin veya Yönetici davet edemez", async () => {
    expect((await t.api(yonetici).post("/invitations", { email: "x@gmail.com", fullName: "X Kişi", roleKey: "admin" })).statusCode).toBe(403);
    expect((await t.api(yonetici).post("/invitations", { email: "y@gmail.com", fullName: "Y Kişi", roleKey: "yonetici" })).statusCode).toBe(403);
  });

  it("Admin kuralla izin verse bile Yönetici Admin atayamaz", async () => {
    const res = await t.api(admin).put("/settings", { values: { "invite.managerAssignableRoles": ["admin", "operator"] } });
    expect(res.statusCode).toBe(400);
  });

  it("Yönetici kurallara, yetki tablosuna ve Silinenler alanına erişemez", async () => {
    expect((await t.api(yonetici).get("/settings")).statusCode).toBe(403);
    expect((await t.api(yonetici).put("/settings", { values: { "invite.ttlHours": 5 } })).statusCode).toBe(403);
    expect((await t.api(yonetici).put("/roles/operator/permissions", { grants: [] })).statusCode).toBe(403);
    expect((await t.api(yonetici).get("/deleted/departments")).statusCode).toBe(403);
  });

  it("Yönetici Admin hesaplarını göremez ve değiştiremez", async () => {
    const users = await t.api(yonetici).get("/users");
    expect(ids(users)).toEqual(["yonetici@gmail.com"]);
    const adminId = (await t.api(admin).get("/me")).json().user.id;
    expect((await t.api(yonetici).patch(`/users/${adminId}`, { active: false })).statusCode).toBe(404);
    const roles = (await t.api(yonetici).get("/roles")).json().roles.map((r: { key: string }) => r.key);
    expect(roles).not.toContain("admin");
  });

  it("Admin yetki tablosunu değiştirir; Admin'e özel yetki başka role verilemez", async () => {
    const bad = await t.api(admin).put("/roles/yonetici/permissions", { grants: [{ permission: "rules.manage", scope: null }] });
    expect(bad.statusCode).toBe(400);
    expect((await t.api(admin).put("/roles/admin/permissions", { grants: [] })).statusCode).toBe(400);
    // Yöneticinin davet yetkisini kaldır.
    const roles = (await t.api(admin).get("/roles")).json().roles;
    const grants = roles.find((r: { key: string }) => r.key === "yonetici").grants.filter((g: { permission: string }) => g.permission !== "users.invite");
    expect((await t.api(admin).put("/roles/yonetici/permissions", { grants })).statusCode).toBe(200);
    expect((await t.api(yonetici).post("/invitations", { email: "z@gmail.com", fullName: "Z Kişi", roleKey: "operator" })).statusCode).toBe(403);
  });

  it("Admin yeni rol ekleyebilir", async () => {
    expect((await t.api(admin).post("/roles", { key: "kalite", name: "Kalite Kontrol", rank: 40 })).statusCode).toBe(200);
    expect((await t.api(yonetici).post("/roles", { key: "x_rol", name: "X", rank: 40 })).statusCode).toBe(403);
  });

  it("son aktif Admin'in rolü değiştirilemez", async () => {
    const admin2 = await t.invite(admin, "admin2@gmail.com", "admin");
    const id1 = (await t.api(admin).get("/me")).json().user.id;
    expect((await t.api(admin2).patch(`/users/${id1}`, { roleKey: "yonetici" })).statusCode).toBe(200);
    const id2 = (await t.api(admin2).get("/me")).json().user.id;
    expect((await t.api(admin2).patch(`/users/${id2}`, { roleKey: "yonetici" })).statusCode).toBe(403);
  });
});

describe("görünürlük", () => {
  it("Operatör yalnızca kendini, Kısım Şefi kendi kısmını, Yönetici herkesi (Admin hariç), Admin tümünü görür", async () => {
    const sef = await t.invite(yonetici, "sef@gmail.com", "kisim_sefi", paketleme);
    const op1 = await t.invite(yonetici, "op1@gmail.com", "operator", paketleme);
    await t.invite(yonetici, "op2@gmail.com", "operator", kaynak);

    expect(ids(await t.api(op1).get("/users"))).toEqual(["op1@gmail.com"]);
    expect(ids(await t.api(sef).get("/users"))).toEqual(["op1@gmail.com", "sef@gmail.com"]);
    expect(ids(await t.api(yonetici).get("/users"))).toEqual(["op1@gmail.com", "op2@gmail.com", "sef@gmail.com", "yonetici@gmail.com"]);
    expect(ids(await t.api(admin).get("/users"))).toHaveLength(5);
  });

  it("Operatör ve Kısım Şefi davet gönderemez, kullanıcı yönetemez", async () => {
    const sef = await t.invite(yonetici, "sef@gmail.com", "kisim_sefi", paketleme);
    const op = await t.invite(yonetici, "op@gmail.com", "operator", paketleme);
    for (const token of [sef, op]) {
      expect((await t.api(token).post("/invitations", { email: "q@gmail.com", fullName: "Q Kişi", roleKey: "operator" })).statusCode).toBe(403);
    }
    const opId = (await t.api(op).get("/me")).json().user.id;
    expect((await t.api(sef).patch(`/users/${opId}`, { active: false })).statusCode).toBe(403);
  });

  it("denetim kaydı: Yönetici kural değişikliklerini görmez", async () => {
    await t.api(admin).put("/settings", { values: { "invite.ttlHours": 48 } });
    const adminActions = (await t.api(admin).get("/audit")).json().entries.map((e: { action: string }) => e.action);
    const yonActions = (await t.api(yonetici).get("/audit")).json().entries.map((e: { action: string }) => e.action);
    expect(adminActions).toContain("settings.changed");
    expect(yonActions).not.toContain("settings.changed");
    expect(yonActions).toContain("invitation.created");
  });
});

describe("silme: kayıt korunur, yalnızca Admin görür", () => {
  it("silinen bölüm listeden kalkar, Admin Silinenler'de görür ve geri getirir", async () => {
    expect((await t.api(yonetici).del(`/departments/${kaynak}`)).statusCode).toBe(200);
    const names = (await t.api(yonetici).get("/departments")).json().departments.map((d: { name: string }) => d.name);
    expect(names).toEqual(["Paketleme"]);
    const deleted = (await t.api(admin).get("/deleted/departments")).json().departments;
    expect(deleted.map((d: { name: string }) => d.name)).toEqual(["Kaynak Hattı"]);
    expect((await t.api(admin).post(`/deleted/departments/${kaynak}/restore`)).statusCode).toBe(200);
    expect((await t.api(yonetici).get("/departments")).json().departments).toHaveLength(2);
  });
});
