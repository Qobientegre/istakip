import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** Bölüm / hat (Paketleme, Kaynak Hattı …). Silinmez; deletedAt ile gizlenir. */
export const departments = pgTable("departments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: createdAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: uuid("deleted_by"),
}, t => [uniqueIndex("departments_name_uq").on(sql`lower(${t.name})`).where(sql`${t.deletedAt} is null`)]);

export const roles = pgTable("roles", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  rank: integer("rank").notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: createdAt(),
});

export const rolePermissions = pgTable("role_permissions", {
  roleKey: text("role_key").notNull().references(() => roles.key),
  permission: text("permission").notNull(),
  /** all | department | own; kapsamsız yetkilerde null */
  scope: text("scope"),
}, t => [primaryKey({ columns: [t.roleKey, t.permission] })]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Her zaman küçük harf. Google hesabının e-posta adresi. */
  email: text("email").notNull(),
  googleSub: text("google_sub"),
  fullName: text("full_name").notNull(),
  roleKey: text("role_key").notNull().references(() => roles.key),
  departmentId: uuid("department_id").references(() => departments.id),
  active: boolean("active").notNull().default(true),
  invitedBy: uuid("invited_by"),
  createdAt: createdAt(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
}, t => [uniqueIndex("users_email_uq").on(t.email), uniqueIndex("users_google_sub_uq").on(t.googleSub)]);

export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  roleKey: text("role_key").notNull().references(() => roles.key),
  departmentId: uuid("department_id").references(() => departments.id),
  /** Bağlantıdaki belirtecin SHA-256 özeti; belirtecin kendisi saklanmaz. */
  tokenHash: text("token_hash").notNull(),
  invitedBy: uuid("invited_by").notNull().references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedUserId: uuid("accepted_user_id"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedBy: uuid("revoked_by"),
  createdAt: createdAt(),
}, t => [uniqueIndex("invitations_token_uq").on(t.tokenHash), index("invitations_email_idx").on(t.email)]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id),
  client: text("client").notNull(), // web | mobile
  createdAt: createdAt(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, t => [uniqueIndex("sessions_token_uq").on(t.tokenHash)]);

/** Admin'in belirlediği kurallar. Anahtar listesi @istakip/shared SETTINGS içindedir. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by"),
});

/** Yönetimsel olayların değiştirilemez kaydı. */
export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  at: createdAt(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  /** Hedefin bağlı olduğu bölüm (kapsamlı görüntüleme için). */
  departmentId: uuid("department_id"),
  /** true ise yalnızca Admin görür (kural değişikliği, Admin hesapları vb.). */
  adminOnly: boolean("admin_only").notNull().default(false),
  details: jsonb("details"),
}, t => [index("audit_at_idx").on(t.at)]);
