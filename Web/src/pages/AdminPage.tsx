import { useState } from "react";
import { AdminOfficesPanel } from "../admin/AdminOfficesPanel";
import { AdminOperatorsPanel } from "../admin/AdminOperatorsPanel";
import { AdminReportsPanel } from "../admin/AdminReportsPanel";
import { AdminUsersPanel } from "../admin/AdminUsersPanel";
import { AdminContractorsPanel } from "../admin/AdminContractorsPanel";
import { useAuth } from "../auth/AuthContext";
import { PortalHeader } from "../components/PortalHeader";
import {
  BuildingIcon,
  PackageIcon,
  ReportIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
  TruckIcon,
} from "../components/Icons";
import { useI18n } from "../i18n/I18nContext";
import { OperatorQueue } from "../operator/OperatorQueue";

type AdminModule =
  "users" | "operators" | "offices" | "contractors" | "postal-items" | "reports";

const modules = [
  {
    id: "users" as const,
    label: "Users",
    description: "Accounts and access",
    icon: UsersIcon,
  },
  {
    id: "operators" as const,
    label: "Operators",
    description: "Staff and assignments",
    icon: ShieldIcon,
  },
  {
    id: "offices" as const,
    label: "Post offices",
    description: "Postal network",
    icon: BuildingIcon,
  },
  {
    id: "contractors" as const,
    label: "Contractors",
    description: "Carriers and tariffs",
    icon: TruckIcon,
  },
  {
    id: "postal-items" as const,
    label: "Postal items",
    description: "Tracking and processing",
    icon: PackageIcon,
  },
  {
    id: "reports" as const,
    label: "Reports",
    description: "Administrative exports",
    icon: ReportIcon,
  },
];

export function AdminPage() {
  const { t } = useI18n();
  const { user, authRequest, download } = useAuth();
  const [active, setActive] = useState<AdminModule>("users");

  return (
    <main className="admin-page">
      <PortalHeader
        className="admin-header"
        links={[{ label: "My account", to: "/account" }]}
      />

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-intro">
            <span className="admin-crown">
              <UserIcon />
            </span>
            <div>
              <small>{t("Administrator")}</small>
              <strong>{user?.fullName ?? user?.email}</strong>
            </div>
          </div>
          <nav aria-label={t("Administrator modules")}>
            {modules.map((module) => {
              const Icon = module.icon;
              return (
                <button
                  className={`admin-nav-item ${active === module.id ? "active" : ""}`}
                  type="button"
                  key={module.id}
                  onClick={() => setActive(module.id)}
                >
                  <span>
                    <Icon />
                  </span>
                  <span>
                    <strong>{t(module.label)}</strong>
                    <small>{t(module.description)}</small>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="admin-sidebar-note">
            <strong>{t("Administrator access")}</strong>
            <p>{t("These controls are available to administrators only.")}</p>
          </div>
        </aside>

        <div className="admin-main">
          <section className="admin-hero">
            <div>
              <span className="eyebrow">{t("Administration")}</span>
              <h1>{t("Admin workspace")}</h1>
              <p>
                {t(
                  "Manage users, operators, contractors, post offices, postal items, and reports.",
                )}
              </p>
            </div>
          </section>
          {active === "users" && user && (
            <AdminUsersPanel currentUserId={user.id} request={authRequest} />
          )}
          {active === "operators" && (
            <AdminOperatorsPanel request={authRequest} />
          )}
          {active === "offices" && <AdminOfficesPanel request={authRequest} />}
          {active === "contractors" && (
            <AdminContractorsPanel request={authRequest} download={download} />
          )}
          {active === "postal-items" && (
            <OperatorQueue officeId={null} request={authRequest} />
          )}
          {active === "reports" && <AdminReportsPanel download={download} />}
        </div>
      </div>
    </main>
  );
}
