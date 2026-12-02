import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { Feedback } from "../components/Feedback";
import { BuildingIcon, ClockIcon, PackageIcon } from "../components/Icons";
import { PortalHeader } from "../components/PortalHeader";
import { ApiError, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { OperatorQueue } from "../operator/OperatorQueue";
import { OperatorCreatePostalItem } from "../operator/OperatorCreatePostalItem";
import type { OperatorDashboard } from "../operator/types";
import { useI18n } from "../i18n/I18nContext";

function SummaryCard({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: number;
  note: string;
  icon: ReactNode;
}) {
  return (
    <article className="operator-summary-card">
      <span className="operator-summary-icon" aria-hidden="true">
        {icon}
      </span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </article>
  );
}

export function OperatorDashboardPage() {
  const { t } = useI18n();
  const { authRequest } = useAuth();
  const [dashboard, setDashboard] = useState<OperatorDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [officeRequired, setOfficeRequired] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    setOfficeRequired(false);
    try {
      setDashboard(await authRequest<OperatorDashboard>("/operator/dashboard"));
    } catch (caught) {
      setDashboard(null);
      setOfficeRequired(
        caught instanceof ApiError &&
          caught.code === "OPERATOR_OFFICE_REQUIRED",
      );
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [authRequest]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const itemUpdated = () => {
    setReloadKey((current) => current + 1);
    void loadDashboard();
  };

  return (
    <main className="postal-page operator-page">
      <PortalHeader links={[{ label: "My account", to: "/account" }]} />
      <div className="postal-content operator-content">
        <section className="operator-hero">
          <div>
            <span className="eyebrow">{t("Postal operations")}</span>
            <h1>{t("Operator workspace")}</h1>
            <p>{t("Process postal items assigned to your post office.")}</p>
          </div>
          {dashboard && (
            <div className="operator-office-ticket">
              <span className="operator-office-icon">
                <BuildingIcon />
              </span>
              <div>
                <span>{t("Assigned post office")}</span>
                <strong>{dashboard.office.postIndex}</strong>
                <p>{dashboard.office.address}</p>
                {dashboard.office.isWarehouse && (
                  <small>{t("Warehouse")}</small>
                )}
                {dashboard.office.phone && (
                  <small>{dashboard.office.phone}</small>
                )}
              </div>
            </div>
          )}
        </section>

        {loading && !dashboard && (
          <section
            className="postal-panel operator-loading"
            aria-label={t("Loading operator workspace")}
          >
            <div className="large-loader" />
            <p>{t("Loading your post office…")}</p>
          </section>
        )}

        {!loading && error && (
          <section className="postal-panel operator-access-panel">
            <Feedback tone="error">{error}</Feedback>
            {officeRequired && (
              <p>
                {t(
                  "An administrator must assign your operator account to a post office before you can process postal items. You can still update your details in",
                )}{" "}
                <AppLink to="/account">{t("account settings")}</AppLink>.
              </p>
            )}
          </section>
        )}

        {dashboard && (
          <>
            <section
              className="operator-summary-grid"
              aria-label={t("Post office summary")}
            >
              <SummaryCard
                label={t("Open tasks")}
                value={dashboard.summary.openTasks}
                note={t("Items with an available office action")}
                icon={<PackageIcon />}
              />
              <SummaryCard
                label={t(
                  dashboard.operator.role === "warehouse_operator"
                    ? "Incoming to warehouse"
                    : "Incoming",
                )}
                value={dashboard.summary.incomingItems}
                note={t(
                  dashboard.operator.role === "warehouse_operator"
                    ? "Items moving from post offices to this warehouse"
                    : "Items currently in transit here",
                )}
                icon={<BuildingIcon />}
              />
              <SummaryCard
                label={t(
                  dashboard.operator.role === "warehouse_operator"
                    ? "At warehouse"
                    : "Delivered to post office",
                )}
                value={dashboard.summary.readyItems}
                note={t(
                  dashboard.operator.role === "warehouse_operator"
                    ? "Items waiting to be handed to a contractor"
                    : "Items waiting to be issued to recipients",
                )}
                icon={<PackageIcon />}
              />
              <SummaryCard
                label={t("Processed today")}
                value={dashboard.summary.processedToday}
                note={t("Status updates recorded by you")}
                icon={<ClockIcon />}
              />
            </section>

            {dashboard.operator.role === "operator" && (
              <OperatorCreatePostalItem
                officeId={dashboard.office.id}
                request={authRequest}
                onCreated={itemUpdated}
              />
            )}

            <OperatorQueue
              officeId={dashboard.office.id}
              request={authRequest}
              reloadKey={reloadKey}
              onItemUpdated={itemUpdated}
            />
          </>
        )}
      </div>
    </main>
  );
}
