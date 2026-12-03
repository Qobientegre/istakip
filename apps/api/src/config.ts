import { z } from "zod";

const bool = z.enum(["0", "1", "true", "false"]).transform(v => v === "1" || v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().default(8788),
  HOST: z.string().default("0.0.0.0"),
  /** Dış adres; davet bağlantıları bunun üzerinden üretilir. */
  PUBLIC_URL: z.string().url().default("http://localhost:5173"),
  /** PostgreSQL bağlantısı. Boşsa gömülü PGlite kullanılır (geliştirme). */
  DATABASE_URL: z.string().optional(),
  PGLITE_DIR: z.string().default(".data/pglite"),
  /** Gömülü veritabanı için otomatik günlük yedek klasörü. */
  BACKUP_DIR: z.string().optional(),
  /** Yedeklerin ayrıca kopyalanacağı ikinci klasör (ör. Google Drive masaüstü klasörü). */
  BACKUP_COPY_DIR: z.string().optional(),
  /** Google OAuth istemci kimlikleri (web, Android, iOS), virgülle ayrılmış. */
  GOOGLE_CLIENT_IDS: z.string().default(""),
  /** İlk Admin: bu Gmail adresi sistemde hiç Admin yokken giriş yaparsa Admin olur. */
  BOOTSTRAP_ADMIN_EMAIL: z.string().email().optional(),
  /** Davet e-postalarını gönderen Gmail hesabı ve uygulama şifresi. Boşsa e-postalar günlüğe yazılır. */
  GMAIL_USER: z.string().email().optional(),
  GMAIL_APP_PASSWORD: z.string().optional(),
  MAIL_FROM_NAME: z.string().default("İş Takip"),
  /** Yalnızca geliştirme: Google olmadan e-postayla giriş. Üretimde açılamaz. */
  AUTH_DEV_LOGIN: bool.default(false),
  /** Derlenmiş web panelinin klasörü; verilirse sunucu tarafından sunulur. */
  ADMIN_STATIC_DIR: z.string().optional(),
});

export type Config = z.infer<typeof schema> & { googleClientIds: string[] };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Boş bırakılmış ayarlar (ör. "GMAIL_USER=") hiç yazılmamış sayılır.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(i => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Ayar hatası (ayarlar.env):\n${lines}`);
  }
  const parsed = result.data;
  if (parsed.NODE_ENV === "production" && parsed.AUTH_DEV_LOGIN) {
    throw new Error("AUTH_DEV_LOGIN üretim ortamında açılamaz.");
  }
  return {
    ...parsed,
    googleClientIds: parsed.GOOGLE_CLIENT_IDS.split(",").map(s => s.trim()).filter(Boolean),
  };
}
