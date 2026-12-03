import { PERMISSIONS, SCOPE_LABELS, SCOPES, type Grant, type Scope } from "@istakip/shared";
import { useEffect, useState, type FormEvent } from "react";
import { api, type Role } from "../api";
import { useData } from "../useData";

type Matrix = Record<string, Record<string, Scope | null | undefined>>; // role -> permission -> scope (undefined = yok)

const groups = [...new Set(PERMISSIONS.map(p => p.group))];

export function RolesPage() {
  const roles = useData<{ roles: Role[] }>("/roles");
  const [matrix, setMatrix] = useState<Matrix>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [newRole, setNewRole] = useState({ key: "", name: "", rank: 40, description: "" });

  useEffect(() => {
    if (!roles.data) return;
    const m: Matrix = {};
    for (const r of roles.data.roles) m[r.key] = Object.fromEntries((r.grants ?? []).map(g => [g.permission, g.scope]));
    setMatrix(m);
    setDirty(new Set());
  }, [roles.data]);

  const set = (roleKey: string, permission: string, scope: Scope | null | undefined) => {
    setMatrix(m => ({ ...m, [roleKey]: { ...m[roleKey], [permission]: scope } }));
    setDirty(d => new Set(d).add(roleKey));
  };

  const save = async () => {
    try {
      for (const roleKey of dirty) {
        const grants: Grant[] = Object.entries(matrix[roleKey] ?? {})
          .filter(([, scope]) => scope !== undefined)
          .map(([permission, scope]) => ({ permission, scope: scope ?? null }));
        await api(`/roles/${roleKey}/permissions`, { method: "PUT", body: { grants } });
      }
      setMsg({ ok: true, text: "Yetki tablosu kaydedildi." });
      await roles.reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  const addRole = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("/roles", { method: "POST", body: newRole });
      setMsg({ ok: true, text: `${newRole.name} rolü eklendi.` });
      setNewRole({ key: "", name: "", rank: 40, description: "" });
      await roles.reload();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  };

  const list = roles.data?.roles ?? [];
  return (
    <section>
      <div className="toolbar">
        <h2>Roller ve Yetkiler</h2>
        <button className="primary" disabled={!dirty.size} onClick={() => void save()}>Değişiklikleri kaydet</button>
      </div>
      <p className="muted">Her hücre bir kuraldır. Admin her zaman tüm yetkilere sahiptir; kilitli satırlar yalnızca Admin'e aittir ve başka role verilemez.</p>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      <div className="table-wrap">
        <table className="matrix">
          <thead><tr><th>Yetki</th>{list.map(r => <th key={r.key}>{r.name}<br /><small className="muted">rütbe {r.rank}</small></th>)}</tr></thead>
          <tbody>
            {groups.map(group => [
              <tr key={group} className="group"><td colSpan={list.length + 1}>{group}</td></tr>,
              ...PERMISSIONS.filter(p => p.group === group).map(p => (
                <tr key={p.key}>
                  <td>{p.adminOnly && "🔒 "}{p.label}</td>
                  {list.map(r => {
                    const value = matrix[r.key]?.[p.key];
                    const locked = r.key === "admin" || !!p.adminOnly;
                    if (p.scoped) {
                      return (
                        <td key={r.key}>
                          <select disabled={locked} aria-label={`${r.name} · ${p.label}`} value={value ?? ""}
                            onChange={e => set(r.key, p.key, (e.target.value || undefined) as Scope | undefined)}>
                            <option value="">—</option>
                            {SCOPES.map(s => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
                          </select>
                        </td>
                      );
                    }
                    return (
                      <td key={r.key} className="center">
                        <input type="checkbox" disabled={locked} aria-label={`${r.name} · ${p.label}`} checked={value !== undefined}
                          onChange={e => set(r.key, p.key, e.target.checked ? null : undefined)} />
                      </td>
                    );
                  })}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>

      <form className="card form-grid" onSubmit={addRole}>
        <h3>Yeni rol</h3>
        <label>Anahtar<input required pattern="[a-z][a-z0-9_]{1,30}" placeholder="kalite_kontrol" value={newRole.key} onChange={e => setNewRole({ ...newRole, key: e.target.value })} /></label>
        <label>Ad<input required value={newRole.name} onChange={e => setNewRole({ ...newRole, name: e.target.value })} /></label>
        <label>Rütbe (1–99)<input required type="number" min={1} max={99} value={newRole.rank} onChange={e => setNewRole({ ...newRole, rank: Number(e.target.value) })} /></label>
        <label>Açıklama<input value={newRole.description} onChange={e => setNewRole({ ...newRole, description: e.target.value })} /></label>
        <button className="primary">Rol ekle</button>
        <p className="muted full">Rütbe, kimin kimi yönetebileceğini belirler: Yönetici 80, Kısım Şefi 50, Operatör 10. Yeni rol yetkisiz başlar; yukarıdaki tablodan yetki verin.</p>
      </form>
    </section>
  );
}
