import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, type MeResponse } from "../api";
import { useAuth } from "../auth";
import { GoogleButton } from "../GoogleButton";

interface PublicConfig { googleClientId: string | null; devLogin: boolean }

function useConfig() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => { api<PublicConfig>("/config").then(setConfig).catch(() => setConfig({ googleClientId: null, devLogin: false })); }, []);
  return config;
}

function SignIn({ inviteToken }: { inviteToken?: string }) {
  const config = useConfig();
  const { setMe } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [devEmail, setDevEmail] = useState("");

  const done = (me: MeResponse) => { setMe(me); navigate("/", { replace: true }); };
  const onCredential = useCallback((idToken: string) => {
    setError(null);
    api<MeResponse>("/auth/google", { method: "POST", body: { idToken, inviteToken, client: "web" } }).then(done).catch(e => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteToken]);

  const devLogin = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    api<MeResponse>("/auth/dev", { method: "POST", body: { email: devEmail, inviteToken, client: "web" } }).then(done).catch(e => setError(e.message));
  };

  if (!config) return <p className="muted">Yükleniyor…</p>;
  return (
    <div className="stack">
      {config.googleClientId
        ? <GoogleButton clientId={config.googleClientId} onCredential={onCredential} />
        : <p className="warn">Google ile giriş henüz yapılandırılmadı (GOOGLE_CLIENT_IDS).</p>}
      {config.devLogin && (
        <form onSubmit={devLogin} className="dev">
          <small>Geliştirme girişi (yalnızca test ortamı)</small>
          <input type="email" required placeholder="ornek@gmail.com" value={devEmail} onChange={e => setDevEmail(e.target.value)} />
          <button>Giriş</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function LoginPage() {
  return (
    <div className="card login">
      <h1>Üretim İş Takip Sistemi</h1>
      <p className="muted">Bu sisteme yalnızca davet edilen kullanıcılar girebilir. Davet edildiğiniz Gmail hesabıyla giriş yapın.</p>
      <SignIn />
    </div>
  );
}

interface InviteInfo { fullName: string; email: string; roleName: string; status: string }
const STATUS: Record<string, string> = {
  accepted: "Bu davet daha önce kullanıldı. Doğrudan giriş yapabilirsiniz.",
  revoked: "Bu davet iptal edildi.",
  expired: "Bu davetin süresi dolmuş. Yöneticinizden yeni davet isteyin.",
};

export function InviteAcceptPage() {
  const { token = "" } = useParams();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api<InviteInfo>(`/invitations/lookup/${token}`).then(setInfo).catch(e => setError(e.message)); }, [token]);
  return (
    <div className="card login">
      <h1>Davet</h1>
      {error && <p className="error">{error}</p>}
      {info && (
        <>
          <p>Merhaba <b>{info.fullName}</b>, sisteme <b>{info.roleName}</b> olarak davet edildiniz.</p>
          {info.status === "pending"
            ? <><p className="muted">Devam etmek için davetin gönderildiği Gmail hesabıyla ({info.email}) giriş yapın.</p><SignIn inviteToken={token} /></>
            : <p className="warn">{STATUS[info.status]}</p>}
        </>
      )}
    </div>
  );
}
