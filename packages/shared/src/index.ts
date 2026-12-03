/**
 * Sunucu, web paneli ve mobil uygulamanın ortak kullandığı tanımlar:
 * roller, yetki kataloğu ve Admin'in değiştirebildiği kurallar (ayarlar).
 */

// ---------------------------------------------------------------- Roller

export const SYSTEM_ROLES = ["admin", "yonetici", "kisim_sefi", "operator"] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLES)[number];

export interface RoleDefinition {
  key: string;
  name: string;
  /** Yüksek rank daha yetkili. Bir kullanıcı yalnızca kendinden düşük rank'lı kullanıcıları yönetebilir. */
  rank: number;
  description: string;
}

export const DEFAULT_ROLES: RoleDefinition[] = [
  { key: "admin", name: "Admin", rank: 100, description: "Tüm sistemi ve kuralları yönetir." },
  { key: "yonetici", name: "Yönetici", rank: 80, description: "Davet eder, yetki atar; Admin yetkilerine ulaşamaz." },
  { key: "kisim_sefi", name: "Kısım Şefi", rank: 50, description: "Kendi kısmının işlerini planlar ve atar." },
  { key: "operator", name: "Operatör", rank: 10, description: "Kendisine atanan işleri görür ve tamamlar." },
];

// ---------------------------------------------------------------- Yetkiler

/** Görme yetkilerinin kapsamı. */
export const SCOPES = ["all", "department", "own"] as const;
export type Scope = (typeof SCOPES)[number];
export const SCOPE_LABELS: Record<Scope, string> = {
  all: "Tümü",
  department: "Kendi kısmı",
  own: "Yalnızca kendisi",
};

export interface PermissionDefinition {
  key: string;
  label: string;
  group: string;
  /** true ise bu yetki yalnızca Admin rolünde olabilir; başka role verilemez. */
  adminOnly?: boolean;
  /** true ise yetki bir kapsamla (tümü / kendi kısmı / kendisi) verilir. */
  scoped?: boolean;
}

export const PERMISSIONS: PermissionDefinition[] = [
  // Sistem (yalnızca Admin)
  { key: "rules.manage", label: "Kuralları, rolleri ve yetki tablosunu değiştirme", group: "Sistem", adminOnly: true },
  { key: "admins.manage", label: "Admin tanımlama ve Admin hesaplarını yönetme", group: "Sistem", adminOnly: true },
  { key: "deleted.view", label: "\"Silinenler\" alanını görme ve geri getirme", group: "Sistem", adminOnly: true },
  // Kullanıcılar
  { key: "users.view", label: "Kullanıcıları görme", group: "Kullanıcılar", scoped: true },
  { key: "users.invite", label: "Davet gönderme", group: "Kullanıcılar" },
  { key: "users.manage", label: "Rol/bölüm atama, kullanıcı pasifleştirme", group: "Kullanıcılar" },
  { key: "departments.manage", label: "Bölüm/hat tanımlama", group: "Kullanıcılar" },
  { key: "audit.view", label: "Denetim kayıtlarını görme", group: "Kullanıcılar", scoped: true },
  // İşler (Aşama 2'de kullanılacak)
  { key: "tasks.view", label: "İşleri görme", group: "İşler", scoped: true },
  { key: "tasks.create", label: "İş ekleme, düzenleme ve atama", group: "İşler", scoped: true },
  { key: "tasks.complete", label: "Kendine atanan işi tamamlama / geri alma", group: "İşler" },
  { key: "tasks.comment", label: "İşe not/yorum ekleme", group: "İşler" },
  { key: "tasks.delete", label: "İş silme (kullanıcılara silinmiş görünür)", group: "İşler", scoped: true },
  { key: "archive.view", label: "Arşivi görme", group: "İşler", scoped: true },
  // Mesajlaşma (Aşama 4'te kullanılacak)
  { key: "messages.send", label: "Mesaj, dosya ve görsel gönderme", group: "Mesajlaşma" },
  { key: "groups.create", label: "Grup sohbeti açma", group: "Mesajlaşma", scoped: true },
];

export const PERMISSION_KEYS = PERMISSIONS.map(p => p.key);
export const permissionByKey = new Map(PERMISSIONS.map(p => [p.key, p]));

export interface Grant {
  permission: string;
  scope: Scope | null;
}

const all = (permission: string): Grant => ({ permission, scope: permissionByKey.get(permission)?.scoped ? "all" : null });
const dept = (permission: string): Grant => ({ permission, scope: "department" });
const own = (permission: string): Grant => ({ permission, scope: "own" });
const plain = (permission: string): Grant => ({ permission, scope: null });

/** Raporun 6. bölümündeki yetki tablosu (varsayılan; Admin değiştirebilir). Admin her zaman tüm yetkilere sahiptir. */
export const DEFAULT_GRANTS: Record<string, Grant[]> = {
  admin: PERMISSION_KEYS.map(all),
  yonetici: [
    all("users.view"), plain("users.invite"), plain("users.manage"), plain("departments.manage"), all("audit.view"),
    all("tasks.view"), all("tasks.create"), plain("tasks.complete"), plain("tasks.comment"), all("tasks.delete"), all("archive.view"),
    plain("messages.send"), all("groups.create"),
  ],
  kisim_sefi: [
    dept("users.view"), dept("audit.view"),
    dept("tasks.view"), dept("tasks.create"), plain("tasks.complete"), plain("tasks.comment"), dept("tasks.delete"), dept("archive.view"),
    plain("messages.send"), dept("groups.create"),
  ],
  operator: [
    own("users.view"), own("audit.view"),
    own("tasks.view"), plain("tasks.complete"), plain("tasks.comment"), own("archive.view"),
    plain("messages.send"),
  ],
};

// ---------------------------------------------------------------- Kurallar (ayarlar)

export interface SettingDefinition {
  key: string;
  label: string;
  group: string;
  type: "number" | "boolean" | "roles";
  default: number | boolean | string[];
  min?: number;
  max?: number;
}

export const SETTINGS: SettingDefinition[] = [
  { key: "invite.ttlHours", label: "Davet bağlantısının geçerlilik süresi (saat)", group: "Davet", type: "number", default: 72, min: 1, max: 720 },
  { key: "invite.managerAssignableRoles", label: "Yöneticinin davet edip atayabileceği roller", group: "Davet", type: "roles", default: ["kisim_sefi", "operator"] },
  { key: "session.ttlDays", label: "Oturum süresi (gün)", group: "Güvenlik", type: "number", default: 30, min: 1, max: 365 },
  { key: "messages.maxFileMb", label: "Mesajlarda en büyük dosya boyutu (MB)", group: "Mesajlaşma", type: "number", default: 25, min: 1, max: 200 },
  { key: "messages.allowFiles", label: "Mesajlarda dosya ve görsel gönderimi", group: "Mesajlaşma", type: "boolean", default: true },
  { key: "tasks.requireDueDate", label: "İşlerde planlanan bitiş tarihi zorunlu", group: "İşler", type: "boolean", default: false },
];

export const settingByKey = new Map(SETTINGS.map(s => [s.key, s]));
export type SettingsMap = Record<string, number | boolean | string[]>;
export const DEFAULT_SETTINGS: SettingsMap = Object.fromEntries(SETTINGS.map(s => [s.key, s.default]));

// ---------------------------------------------------------------- API tipleri

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  roleKey: string;
  roleName: string;
  departmentId: string | null;
  departmentName: string | null;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface MeResponse {
  user: PublicUser;
  permissions: Grant[];
}
