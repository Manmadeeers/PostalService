import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { Feedback } from "../components/Feedback";
import { BuildingIcon, ClockIcon, PackageIcon } from "../components/Icons";
import { PortalHeader } from "../components/PortalHeader";
import { ApiError, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { OperatorQueue } from "../operator/OperatorQueue";
import type { OperatorDashboard } from "../operator/types";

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
      <span className="operator-summary-icon" aria-hidden="true">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </article>
  );
}

export function OperatorDashboardPage() {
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
        caught instanceof ApiError && caught.code === "OPERATOR_OFFICE_REQUIRED",
      );
      setError(getErrorMessage(caught));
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
            <span className="eyebrow">Postal operations</span>
            <h1>Operator workspace</h1>
            <p>Process postal items assigned to your post office.</p>
          </div>
          {dashboard && (
            <div className="operator-office-ticket">
              <span className="operator-office-icon"><BuildingIcon /></span>
              <div>
                <span>Assigned post office</span>
                <strong>{dashboard.office.postIndex}</strong>
                <p>{dashboard.office.address}</p>
                {dashboard.office.phone && <small>{dashboard.office.phone}</small>}
              </div>
            </div>
          )}
        </section>

        {loading && !dashboard && (
          <section className="postal-panel operator-loading" aria-label="Loading operator workspace">
            <div className="large-loader" />
            <p>Loading your post office…</p>
          </section>
        )}

        {!loading && error && (
          <section className="postal-panel operator-access-panel">
            <Feedback tone="error">{error}</Feedback>
            {officeRequired && (
              <p>
                An administrator must assign your operator account to a post office
                before you can process postal items. You can still update your details
                in <AppLink to="/account">account settings</AppLink>.
              </p>
            )}
          </section>
        )}

        {dashboard && (
          <>
            <section className="operator-summary-grid" aria-label="Post office summary">
              <SummaryCard
                label="Open tasks"
                value={dashboard.summary.openTasks}
                note="Items with an available office action"
                icon={<PackageIcon />}
              />
              <SummaryCard
                label="Incoming"
                value={dashboard.summary.incomingItems}
                note="Items currently in transit here"
                icon={<BuildingIcon />}
              />
              <SummaryCard
                label="Ready for pickup"
                value={dashboard.summary.readyForPickup}
                note="Items waiting for collection"
                icon={<PackageIcon />}
              />
              <SummaryCard
                label="Processed today"
                value={dashboard.summary.processedToday}
                note="Status updates recorded by you"
                icon={<ClockIcon />}
              />
            </section>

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
