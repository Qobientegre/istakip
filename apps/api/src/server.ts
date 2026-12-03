import { buildApp } from "./app.js";
import { writeBackup } from "./backup.js";
import { createGoogleVerifier } from "./auth/google.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { seed } from "./db/seed.js";
import { createGmailMailer, createLogMailer } from "./mail/mailer.js";

const config = loadConfig();
const { db, close, dump } = await openDatabase({ url: config.DATABASE_URL, pgliteDir: config.PGLITE_DIR });
await seed(db);

const gmailReady = Boolean(config.GMAIL_USER && config.GMAIL_APP_PASSWORD);
const mailer = gmailReady
  ? createGmailMailer(config.GMAIL_USER!, config.GMAIL_APP_PASSWORD!, config.MAIL_FROM_NAME)
  : createLogMailer(msg => console.log(msg));

const app = await buildApp({
  db,
  config,
  google: createGoogleVerifier(config.googleClientIds),
  mailer,
  exposeInviteLinks: !gmailReady && config.NODE_ENV !== "production",
});

if (!gmailReady) app.log.warn("Gmail ayarlı değil: davet e-postaları gönderilmeyecek, günlüğe yazılacak.");
if (!config.googleClientIds.length) app.log.warn("GOOGLE_CLIENT_IDS boş: Google ile giriş çalışmaz.");

// Gömülü veritabanında açılışta ve her 24 saatte bir otomatik yedek (son 30 yedek tutulur).
if (dump && config.BACKUP_DIR) {
  const run = () => writeBackup(dump, config.BACKUP_DIR!, 30, config.BACKUP_COPY_DIR)
    .then(file => app.log.info(`Yedek alındı: ${file}`))
    .catch(error => app.log.error(error, "Yedek alınamadı"));
  void run();
  setInterval(run, 24 * 3_600_000).unref();
}

const shutdown = async () => {
  await app.close();
  await close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port: config.PORT, host: config.HOST });
