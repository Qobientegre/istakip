import type { SettingDefinition, SettingsMap } from "@istakip/shared";
import { useEffect, useState } from "react";
import { api, type Role } from "../api";
import { useData } from "../useData";

export function SettingsPage() {
  const data = useData<{ definitions: SettingDefinition[]; values: SettingsMap }>("/settings");
  const roles = useData<{ roles: Role[] }>("/roles");
  const [values, setValues] = useState<SettingsMap>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (data.data) setValues(data.data.values); }, [data.data]);

  const save = async () => {
    try {
      await api("/settings", { method: "PUT", body: { values } });
      setMsg({ ok: true, text: "Kurallar kaydedildi." });
      await data.reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  const defs = data.data?.definitions ?? [];
  const groups = [...new Set(defs.map(d => d.group))];
  return (
    <section>
      <div className="toolbar">
        <h2>Kurallar</h2>
        <button className="primary" onClick={() => void save()}>Kaydet</button>
      </div>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      {groups.map(g => (
        <div key={g} className="card form-grid">
          <h3>{g}</h3>
          {defs.filter(d => d.group === g).map(d => (
            <label key={d.key} className="full">
              {d.label}
              {d.type === "number" && (
                <input type="number" min={d.min} max={d.max} value={Number(values[d.key] ?? d.default)}
                  onChange={e => setValues({ ...values, [d.key]: Number(e.target.value) })} />
              )}
              {d.type === "boolean" && (
                <select value={String(values[d.key] ?? d.default)} onChange={e => setValues({ ...values, [d.key]: e.target.value === "true" })}>
                  <option value="true">Evet</option><option value="false">Hayır</option>
                </select>
              )}
              {d.type === "roles" && (
                <span className="checks">
                  {(roles.data?.roles ?? []).filter(r => r.key !== "admin").map(r => {
                    const list = (values[d.key] as string[] | undefined) ?? [];
                    return (
                      <label key={r.key} className="inline">
                        <input type="checkbox" checked={list.includes(r.key)}
                          onChange={e => setValues({ ...values, [d.key]: e.target.checked ? [...list, r.key] : list.filter(k => k !== r.key) })} />
                        {r.name}
                      </label>
                    );
                  })}
                </span>
              )}
            </label>
          ))}
        </div>
      ))}
    </section>
  );
}
