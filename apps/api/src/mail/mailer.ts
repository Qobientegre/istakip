import nodemailer from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Gmail hesabı (uygulama şifresiyle) üzerinden gönderim. */
export function createGmailMailer(user: string, appPassword: string, fromName: string): Mailer {
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass: appPassword } });
  return {
    async send(message) {
      await transport.sendMail({ from: { name: fromName, address: user }, ...message });
    },
  };
}

/** Gmail yapılandırılmamışsa: e-postayı gönderme, günlüğe yaz (geliştirme). */
export function createLogMailer(log: (msg: string) => void): Mailer {
  return {
    async send(message) {
      log(`[e-posta] Alıcı: ${message.to} | Konu: ${message.subject}\n${message.text}`);
    },
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function inviteEmail(opts: { fullName: string; inviterName: string; roleName: string; link: string; expiresAt: Date }): Omit<MailMessage, "to"> {
  const until = opts.expiresAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" });
  const text = [
    `Merhaba ${opts.fullName},`,
    ``,
    `${opts.inviterName} sizi Üretim İş Takip Sistemi'ne "${opts.roleName}" olarak davet etti.`,
    `Daveti kabul etmek için bu bağlantıyı açın ve bu e-postanın geldiği Gmail hesabıyla giriş yapın:`,
    opts.link,
    ``,
    `Bağlantı tek kullanımlıktır ve ${until} tarihine kadar geçerlidir.`,
    `Bu daveti beklemiyorsanız e-postayı yok sayabilirsiniz.`,
  ].join("\n");
  const html = `<p>Merhaba ${escapeHtml(opts.fullName)},</p>
<p>${escapeHtml(opts.inviterName)} sizi <b>Üretim İş Takip Sistemi</b>'ne <b>${escapeHtml(opts.roleName)}</b> olarak davet etti.</p>
<p><a href="${escapeHtml(opts.link)}" style="display:inline-block;background:#1f4e8c;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">Daveti kabul et</a></p>
<p>Bu e-postanın geldiği Gmail hesabıyla giriş yapmanız gerekir. Bağlantı tek kullanımlıktır ve ${escapeHtml(until)} tarihine kadar geçerlidir.</p>
<p style="color:#526174">Bu daveti beklemiyorsanız e-postayı yok sayabilirsiniz.</p>`;
  return { subject: "Üretim İş Takip Sistemi daveti", text, html };
}
