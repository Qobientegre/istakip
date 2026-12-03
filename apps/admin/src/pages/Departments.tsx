import { useState, type FormEvent } from "react";
import { api, type Department } from "../api";
import { useData } from "../useData";

export function DepartmentsPage() {
  const depts = useData<{ departments: Department[] }>("/departments");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    await depts.reload();
  };
  const add = (e: FormEvent) => { e.preventDefault(); void run(() => api("/departments", { method: "POST", body: { name } }), `${name} eklendi.`).then(() => setName("")); };

  return (
    <section>
      <h2>Bölümler / Hatlar</h2>
      <form className="toolbar" onSubmit={add}>
        <input required minLength={2} placeholder="Yeni bölüm adı" value={name} onChange={e => setName(e.target.value)} />
        <button className="primary">Ekle</button>
      </form>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      <ul className="list card">
        {(depts.data?.departments ?? []).map(d => (
          <li key={d.id}>
            <span>{d.name}</span>
            <span className="actions">
              <button onClick={() => { const n = prompt("Yeni ad", d.name); if (n && n !== d.name) void run(() => api(`/departments/${d.id}`, { method: "PATCH", body: { name: n } }), "Ad değiştirildi."); }}>Yeniden adlandır</button>
              <button onClick={() => { if (confirm(`${d.name} silinsin mi? (Kayıt korunur; Admin geri getirebilir.)`)) void run(() => api(`/departments/${d.id}`, { method: "DELETE" }), `${d.name} silindi.`); }}>Sil</button>
            </span>
          </li>
        ))}
        {!depts.data?.departments.length && <li className="muted">Henüz bölüm yok.</li>}
      </ul>
    </section>
  );
}
