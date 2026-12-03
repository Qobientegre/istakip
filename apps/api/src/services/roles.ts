import type { Db } from "../db/client.js";
import { getRole } from "../routes/helpers.js";
import { can, HttpError, isAdmin, type AuthContext } from "./access.js";
import { getSettings } from "./settings.js";

/**
 * Bir kullanıcının belirli bir rolü (davetle veya rol değişikliğiyle) atayıp atayamayacağını denetler.
 * - Admin rolünü yalnızca "admins.manage" yetkisi olan (Admin) atayabilir.
 * - Admin olmayanlar yalnızca Admin'in "invite.managerAssignableRoles" kuralında izin verdiği,
 *   kendi rütbesinden düşük rolleri atayabilir.
 */
export async function assertCanAssignRole(db: Db, auth: AuthContext, roleKey: string) {
  const role = await getRole(db, roleKey);
  if (!role) throw new HttpError(400, "Rol bulunamadı.");
  if (roleKey === "admin") {
    if (!can(auth, "admins.manage")) throw new HttpError(403, "Admin rolünü yalnızca Admin atayabilir.");
    return role;
  }
  if (isAdmin(auth)) return role;
  const settings = await getSettings(db);
  const allowed = settings["invite.managerAssignableRoles"] as string[];
  if (!allowed.includes(roleKey) || role.rank >= auth.roleRank) {
    throw new HttpError(403, `"${role.name}" rolünü atama yetkiniz yok.`);
  }
  return role;
}
