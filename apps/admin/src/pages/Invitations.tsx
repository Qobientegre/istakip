import { useState, type FormEvent } from "react";
import { api, formatDate, type Department, type Invitation, type Role } from "../api";
import { useData } from "../useData";

const STATUS: Record<Invitation["status"], string> = { pending: "Bekliyor", accepted: "Kabul edildi", revoked: "İptal", expired: "Süresi doldu" };

export function InvitationsPage() {
  const invites = useData<{ invitations: Invitation[] }>("/invitations");
  const roles = useData<{ roles: Role[] }>("/roles");
  const depts = useData<{ departments: Department[] }>("/departments");
  const [form, setForm] = useState({ email: "", fullName: "", roleKey: "operator", departmentId: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ link?: string }>("/invitations", { method: "POST", body: { ...form, departmentId: form.departmentId || null } });
      setMsg({ ok: true, text: `Davet ${form.email} adresine gönderildi.`, link: res.link });
      setForm(f => ({ ...f, email: "", fullName: "" }));
      await invites.reload();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const action = async (inv: Invitation, kind: "revoke" | "resend") => {
    try {
      const res = await api<{ link?: string }>(`/invitations/${inv.id}/${kind}`, { method: "POST", body: {} });
      setMsg({ ok: true, text: kind === "revoke" ? "Davet iptal edildi." : `Davet ${inv.email} adresine yeniden gönderildi.`, link: res.link });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
    await invites.reload();
  };

  return (
    <section>
      <h2>Davetler</h2>
      <form className="card form-grid" onSubmit={send}>
        <h3>Yeni davet</h3>
        <label>Ad Soyad<input required minLength={2} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label>
        <label>Gmail adresi<input required type="email" placeholder="ornek@gmail.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
        <label>Rol
          <select value={form.roleKey} onChange={e => setForm({ ...form, roleKey: e.target.value })}>
            {(roles.data?.roles ?? []).map(r => <option key={r.key} value={r.key}>{r.name}</option>)}
          </select>
        </label>
        <label>Bölüm
          <select value={form.departmentId} onChange={e => setForm({ ...form, departmentId: e.target.value })}>
            <option value="">—</option>
            {(depts.data?.departments ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <button className="primary" disabled={busy}>{busy ? "Gönderiliyor…" : "Davet gönder"}</button>
        <p className="muted full">Davet edilen kişiye tek kullanımlık bir bağlantı e-postayla gider. Kişi yalnızca bu Gmail hesabıyla giriş yaparak katılabilir.</p>
      </form>
      {msg && (
        <p className={msg.ok ? "ok" : "error"} role="status">
          {msg.text}
          {msg.link && <><br /><small>Geliştirme ortamı bağlantısı: <a href={msg.link}>{msg.link}</a></small></>}
        </p>
      )}
      {invites.error && <p className="error">{invites.error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th>Durum</th><th>Geçerlilik</th><th /></tr></thead>
          <tbody>
            {(invites.data?.invitations ?? []).map(inv => (
              <tr key={inv.id}>
                <td>{inv.fullName}</td><td>{inv.email}</td><td>{inv.roleName}</td>
                <td><span className={`status ${inv.status}`}>{STATUS[inv.status]}</span></td>
                <td>{formatDate(inv.expiresAt)}</td>
                <td className="actions">
                  {(inv.status === "pending" || inv.status === "expired") && <button onClick={() => void action(inv, "resend")}>Yeniden gönder</button>}
                  {inv.status === "pending" && <button onClick={() => void action(inv, "revoke")}>İptal et</button>}
                </td>
              </tr>
            ))}
            {!invites.data?.invitations.length && <tr><td colSpan={6} className="muted center">Henüz davet yok.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
