import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { PortalHeader } from "../components/PortalHeader";
import { PackageIcon, TruckIcon, UserIcon } from "../components/Icons";
import { ContractorFlightsPanel } from "../contractor/ContractorFlightsPanel";
import { ContractorParcelsPanel } from "../contractor/ContractorParcelsPanel";
import { ContractorProfilePanel } from "../contractor/ContractorProfilePanel";
import { useI18n } from "../i18n/I18nContext";

type ContractorView = "parcels" | "flights" | "profile";

export function ContractorDashboardPage() {
  const { t } = useI18n();
  const { authRequest, download } = useAuth();
  const [view, setView] = useState<ContractorView>("parcels");
  return (
    <main className="postal-page contractor-page">
      <PortalHeader links={[{ label: "My account", to: "/account" }]} />
      <div className="postal-content">
        <section className="contractor-hero">
          <div>
            <span className="eyebrow">{t("Carrier operations")}</span>
            <h1>{t("Contractor workspace")}</h1>
            <p>
              {t(
                "Manage assigned parcels, regular flights, and approved tariffs.",
              )}
            </p>
          </div>
          <span className="postal-hero-icon">
            <TruckIcon />
          </span>
        </section>
        <nav className="contractor-tabs" aria-label={t("Contractor sections")}>
          <button
            type="button"
            className={view === "parcels" ? "active" : ""}
            onClick={() => setView("parcels")}
          >
            <PackageIcon />
            {t("Parcels")}
          </button>
          <button
            type="button"
            className={view === "flights" ? "active" : ""}
            onClick={() => setView("flights")}
          >
            <TruckIcon />
            {t("Flights")}
          </button>
          <button
            type="button"
            className={view === "profile" ? "active" : ""}
            onClick={() => setView("profile")}
          >
            <UserIcon />
            {t("Profile")}
          </button>
        </nav>
        {view === "parcels" && <ContractorParcelsPanel request={authRequest} />}
        {view === "flights" && (
          <ContractorFlightsPanel request={authRequest} download={download} />
        )}
        {view === "profile" && <ContractorProfilePanel request={authRequest} />}
      </div>
    </main>
  );
}
