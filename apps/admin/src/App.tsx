import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import { AuditPage } from "./pages/Audit";
import { DeletedPage } from "./pages/Deleted";
import { DepartmentsPage } from "./pages/Departments";
import { InvitationsPage } from "./pages/Invitations";
import { InviteAcceptPage, LoginPage } from "./pages/Login";
import { RolesPage } from "./pages/Roles";
import { SettingsPage } from "./pages/Settings";
import { UsersPage } from "./pages/Users";

const NAV = [
  { to: "/kullanicilar", label: "Kullanıcılar", perm: "users.view" },
  { to: "/davetler", label: "Davetler", perm: "users.invite" },
  { to: "/bolumler", label: "Bölümler", perm: "departments.manage" },
  { to: "/roller", label: "Roller ve Yetkiler", perm: "rules.manage" },
  { to: "/kurallar", label: "Kurallar", perm: "rules.manage" },
  { to: "/silinenler", label: "Silinenler", perm: "deleted.view" },
  { to: "/denetim", label: "Denetim Kaydı", perm: "audit.view" },
];

export function App() {
  const { me, loading, can, logout } = useAuth();
  if (loading) return <p className="center muted">Yükleniyor…</p>;

  if (!me) {
    return (
      <Routes>
        <Route path="/davet/:token" element={<InviteAcceptPage />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  const nav = NAV.filter(n => can(n.perm));
  return (
    <>
      <header className="top">
        <h1>Üretim İş Takip · Yönetim</h1>
        <div className="who">
          <span>{me.user.fullName} · <b>{me.user.roleName}</b></span>
          <button onClick={() => void logout()}>Çıkış</button>
        </div>
      </header>
      <nav className="tabs">
        {nav.map(n => <NavLink key={n.to} to={n.to}>{n.label}</NavLink>)}
      </nav>
      <main className="page">
        <Routes>
          {can("users.view") && <Route path="/kullanicilar" element={<UsersPage />} />}
          {can("users.invite") && <Route path="/davetler" element={<InvitationsPage />} />}
          {can("departments.manage") && <Route path="/bolumler" element={<DepartmentsPage />} />}
          {can("rules.manage") && <Route path="/roller" element={<RolesPage />} />}
          {can("rules.manage") && <Route path="/kurallar" element={<SettingsPage />} />}
          {can("deleted.view") && <Route path="/silinenler" element={<DeletedPage />} />}
          {can("audit.view") && <Route path="/denetim" element={<AuditPage />} />}
          <Route path="*" element={nav[0] ? <Navigate to={nav[0].to} replace /> : <p className="muted">Bu panelde görebileceğiniz bir bölüm yok. İşlerinizi mobil uygulamadan takip edebilirsiniz.</p>} />
        </Routes>
      </main>
    </>
  );
}
