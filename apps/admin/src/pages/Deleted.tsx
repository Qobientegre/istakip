import { useState } from "react";
import { api, formatDate } from "../api";
import { useData } from "../useData";

interface DeletedDept { id: string; name: string; deletedAt: string }

export function DeletedPage() {
  const depts = useData<{ departments: DeletedDept[] }>("/deleted/departments");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const restore = async (d: DeletedDept) => {
    try { await api(`/deleted/departments/${d.id}/restore`, { method: "POST", body: {} }); setMsg({ ok: true, text: `${d.name} geri getirildi.` }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    await depts.reload();
  };
  return (
    <section>
      <h2>Silinenler</h2>
      <p className="muted">Sistemde hiçbir kayıt kalıcı olarak silinmez. Silinen kayıtlar kullanıcılara görünmez, yalnızca Admin burada görür ve geri getirebilir. Silinen işler, mesajlar ve dosyalar sonraki aşamalarda buraya eklenecek.</p>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      <h3>Bölümler</h3>
      <ul className="list card">
        {(depts.data?.departments ?? []).map(d => (
          <li key={d.id}><span>{d.name} <small className="muted">· silinme: {formatDate(d.deletedAt)}</small></span><button onClick={() => void restore(d)}>Geri getir</button></li>
        ))}
        {!depts.data?.departments.length && <li className="muted">Silinmiş bölüm yok.</li>}
      </ul>
    </section>
  );
}
