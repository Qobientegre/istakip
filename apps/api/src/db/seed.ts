import { DEFAULT_GRANTS, DEFAULT_ROLES } from "@istakip/shared";
import { eq } from "drizzle-orm";
import type { Db } from "./client.js";
import { rolePermissions, roles } from "./schema.js";

/** Sistem rollerini ve varsayılan yetki tablosunu ilk çalıştırmada oluşturur; Admin'in sonradan yaptığı değişikliklere dokunmaz. */
export async function seed(db: Db) {
  for (const role of DEFAULT_ROLES) {
    const inserted = await db.insert(roles)
      .values({ ...role, isSystem: true })
      .onConflictDoNothing()
      .returning({ key: roles.key });
    if (inserted.length) {
      const grants = DEFAULT_GRANTS[role.key] ?? [];
      if (grants.length) await db.insert(rolePermissions).values(grants.map(g => ({ roleKey: role.key, ...g })));
    }
  }
  // Admin her zaman tüm yetkilere sahiptir (yeni eklenen yetkiler dahil).
  await db.delete(rolePermissions).where(eq(rolePermissions.roleKey, "admin"));
  await db.insert(rolePermissions).values(DEFAULT_GRANTS.admin.map(g => ({ roleKey: "admin", ...g })));
}
