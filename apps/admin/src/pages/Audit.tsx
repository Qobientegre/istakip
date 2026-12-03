import { formatDate } from "../api";
import { useData } from "../useData";

interface Entry { id: string; at: string; actorName: string | null; action: string; targetType: string | null; details: unknown }

const LABELS: Record<string, string> = {
  "auth.login": "Giriş yaptı",
  "admin.bootstrap": "İlk Admin oluşturuldu",
  "invitation.created": "Davet gönderdi",
  "invitation.resent": "Daveti yeniden gönderdi",
  "invitation.revoked": "Daveti iptal etti",
  "invitation.accepted": "Daveti kabul etti",
  "user.updated": "Kullanıcıyı güncelledi",
  "department.created": "Bölüm ekledi",
  "department.renamed": "Bölümü yeniden adlandırdı",
  "department.deleted": "Bölümü sildi",
  "department.restored": "Bölümü geri getirdi",
  "role.created": "Rol ekledi",
  "role.updated": "Rolü güncelledi",
  "role.permissions_changed": "Yetki tablosunu değiştirdi",
  "settings.changed": "Kuralları değiştirdi",
};

export function AuditPage() {
  const data = useData<{ entries: Entry[] }>("/audit?limit=300");
  return (
    <section>
      <h2>Denetim Kaydı</h2>
      {data.error && <p className="error">{data.error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Zaman</th><th>Kişi</th><th>İşlem</th><th>Ayrıntı</th></tr></thead>
          <tbody>
            {(data.data?.entries ?? []).map(e => (
              <tr key={e.id}>
                <td>{formatDate(e.at)}</td>
                <td>{e.actorName ?? "—"}</td>
                <td>{LABELS[e.action] ?? e.action}</td>
                <td><code className="details">{e.details ? JSON.stringify(e.details) : ""}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
