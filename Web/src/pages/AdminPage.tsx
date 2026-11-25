import { useState } from "react";
import { AdminOfficesPanel } from "../admin/AdminOfficesPanel";
import { AdminReportsPanel } from "../admin/AdminReportsPanel";
import { AdminUsersPanel } from "../admin/AdminUsersPanel";
import { useAuth } from "../auth/AuthContext";
import { PostalMark, ThemeToggle } from "../components/AuthShell";
import { Button } from "../components/Button";
import { BuildingIcon, ReportIcon, UsersIcon } from "../components/Icons";
import { AppLink, navigate } from "../lib/navigation";

type AdminModule = "users" | "offices" | "reports";

const modules = [
  { id: "users" as const, label: "Users", description: "Accounts and access", icon: UsersIcon },
  { id: "offices" as const, label: "Post offices", description: "Postal network", icon: BuildingIcon },
  { id: "reports" as const, label: "Reports", description: "Administrative exports", icon: ReportIcon },
];

export function AdminPage() {
  const { user, authRequest, download, logout } = useAuth();
  const [active, setActive] = useState<AdminModule>("users");
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <main className="admin-page">
      <header className="account-header admin-header">
        <PostalMark />
        <div className="account-header-actions">
          <AppLink to="/account" className="button button-secondary">My account</AppLink>
          <ThemeToggle />
          <Button variant="secondary" loading={signingOut} onClick={signOut}>Sign out</Button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-intro">
            <span className="admin-crown">PS</span>
            <div><small>Administrator</small><strong>{user?.fullName ?? user?.email}</strong></div>
          </div>
          <nav aria-label="Administrator modules">
            {modules.map((module) => {
              const Icon = module.icon;
              return (
                <button className={`admin-nav-item ${active === module.id ? "active" : ""}`} type="button" key={module.id} onClick={() => setActive(module.id)}>
                  <span><Icon /></span>
                  <span><strong>{module.label}</strong><small>{module.description}</small></span>
                </button>
              );
            })}
          </nav>
          <div className="admin-sidebar-note">
            <strong>Protected workspace</strong>
            <p>Every operation requires a current administrator session.</p>
          </div>
        </aside>

        <div className="admin-main">
          <section className="admin-hero">
            <div><span className="eyebrow">Administration</span><h1>Postal operations control.</h1><p>Manage the people and places that keep every route moving.</p></div>
            <span className="admin-hero-stamp">ADMIN<br />ACCESS</span>
          </section>
          {active === "users" && user && <AdminUsersPanel currentUserId={user.id} request={authRequest} />}
          {active === "offices" && <AdminOfficesPanel request={authRequest} />}
          {active === "reports" && <AdminReportsPanel download={download} />}
        </div>
      </div>
    </main>
  );
}
