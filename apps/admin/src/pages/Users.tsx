import { useState } from "react";
import { api, formatDate, type Department, type PublicUser, type Role } from "../api";
import { useAuth } from "../auth";
import { useData } from "../useData";

export function UsersPage() {
  const { me, can } = useAuth();
  const users = useData<{ users: PublicUser[] }>("/users");
  const roles = useData<{ roles: Role[] }>("/roles");
  const depts = useData<{ departments: Department[] }>("/departments");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState("");
  const manage = can("users.manage");

  const update = async (u: PublicUser, changes: Partial<Pick<PublicUser, "roleKey" | "departmentId" | "active">>) => {
    try {
      await api(`/users/${u.id}`, { method: "PATCH", body: changes });
      setMsg({ ok: true, text: `${u.fullName} güncellendi.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    await users.reload();
  };

  const list = (users.data?.users ?? []).filter(u => `${u.fullName} ${u.email} ${u.roleName} ${u.departmentName ?? ""}`.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr")));
  return (
    <section>
      <div className="toolbar">
        <h2>Kullanıcılar</h2>
        <input type="search" placeholder="Ara: ad, e-posta, rol, bölüm" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      {users.error && <p className="error">{users.error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th>Bölüm</th><th>Durum</th><th>Son giriş</th></tr></thead>
          <tbody>
            {list.map(u => {
              const self = u.id === me?.user.id;
              return (
                <tr key={u.id} className={u.active ? "" : "inactive"}>
                  <td>{u.fullName}{self && <span className="tag">siz</span>}</td>
                  <td>{u.email}</td>
                  <td>
                    {manage && !self ? (
                      <select aria-label="Rol" value={u.roleKey} onChange={e => void update(u, { roleKey: e.target.value })}>
                        {(roles.data?.roles ?? []).map(r => <option key={r.key} value={r.key}>{r.name}</option>)}
                      </select>
                    ) : u.roleName}
                  </td>
                  <td>
                    {manage ? (
                      <select aria-label="Bölüm" value={u.departmentId ?? ""} onChange={e => void update(u, { departmentId: e.target.value || null })}>
                        <option value="">—</option>
                        {(depts.data?.departments ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    ) : u.departmentName ?? "—"}
                  </td>
                  <td>
                    {manage && !self
                      ? <button onClick={() => void update(u, { active: !u.active })}>{u.active ? "Pasifleştir" : "Aktifleştir"}</button>
                      : u.active ? "Aktif" : "Pasif"}
                  </td>
                  <td>{formatDate(u.lastLoginAt)}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={6} className="muted center">Kullanıcı yok.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
