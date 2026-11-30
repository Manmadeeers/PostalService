import { useCallback, useEffect, useState } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { SelectField } from "../components/SelectField";
import type {
  ApplicationStatus,
  ContractorApplication,
  TariffChangeRequest,
  TariffRequestStatus,
} from "../contractor/types";
import { useI18n } from "../i18n/I18nContext";
import {
  getErrorMessage,
  saveDownloadedFile,
  type DownloadedFile,
} from "../lib/api";
import { formatDateTime, formatWeight } from "../postal-items/types";

type View = "applications" | "tariffs";

export function AdminContractorsPanel({
  request,
  download,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  download(path: string): Promise<DownloadedFile>;
}) {
  const { language, t } = useI18n();
  const [view, setView] = useState<View>("applications");
  const [applicationStatus, setApplicationStatus] = useState("");
  const [tariffStatus, setTariffStatus] = useState("");
  const [applications, setApplications] = useState<ContractorApplication[]>([]);
  const [tariffs, setTariffs] = useState<TariffChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (view === "applications") {
        const query = applicationStatus ? `?status=${applicationStatus}` : "";
        const result = await request<{ applications: ContractorApplication[] }>(
          `/admin/contractors/applications${query}`,
        );
        setApplications(result.applications);
      } else {
        const query = tariffStatus ? `?status=${tariffStatus}` : "";
        const result = await request<{ requests: TariffChangeRequest[] }>(
          `/admin/contractors/tariff-change-requests${query}`,
        );
        setTariffs(result.requests);
      }
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [applicationStatus, request, tariffStatus, t, view]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (
    kind: "applications" | "tariff-change-requests",
    id: string,
    decision: "approve" | "reject",
  ) => {
    const comment =
      decision === "reject"
        ? window.prompt(t("Enter the rejection reason:"))
        : null;
    if (decision === "reject" && !comment?.trim()) return;
    setBusy(`${kind}:${id}:${decision}`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/contractors/${kind}/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, comment: comment?.trim() || null }),
      });
      setMessage(
        t(decision === "approve" ? "Request approved." : "Request rejected."),
      );
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-contractors-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">{t("Carrier management")}</span>
          <h2 id="admin-contractors-title">{t("Contractors")}</h2>
          <p>
            {t("Review registrations, schedules, routes, and tariff changes.")}
          </p>
        </div>
        <Button
          variant="secondary"
          loading={loading}
          onClick={() => void load()}
        >
          {t("Refresh")}
        </Button>
      </div>
      <div className="postal-view-tabs">
        <button
          type="button"
          className={view === "applications" ? "active" : ""}
          onClick={() => setView("applications")}
        >
          {t("Applications")}
        </button>
        <button
          type="button"
          className={view === "tariffs" ? "active" : ""}
          onClick={() => setView("tariffs")}
        >
          {t("Tariff requests")}
        </button>
      </div>
      <div className="contractor-admin-filter">
        {view === "applications" ? (
          <SelectField
            label="Application status"
            value={applicationStatus}
            onChange={(event) => setApplicationStatus(event.target.value)}
          >
            <option value="">{t("All statuses")}</option>
            {(["pending", "approved", "rejected"] as ApplicationStatus[]).map(
              (status) => (
                <option value={status} key={status}>
                  {t(status)}
                </option>
              ),
            )}
          </SelectField>
        ) : (
          <SelectField
            label="Request status"
            value={tariffStatus}
            onChange={(event) => setTariffStatus(event.target.value)}
          >
            <option value="">{t("All statuses")}</option>
            {(["pending", "approved", "rejected"] as TariffRequestStatus[]).map(
              (status) => (
                <option value={status} key={status}>
                  {t(status)}
                </option>
              ),
            )}
          </SelectField>
        )}
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}
      {view === "applications" && (
        <div className="contractor-admin-list">
          {!loading && applications.length === 0 && (
            <div className="admin-empty">
              {t("No contractor applications found.")}
            </div>
          )}
          {applications.map((application) => (
            <article
              className="contractor-application-card"
              key={application.id}
            >
              <header>
                <div>
                  <span
                    className={`carrier-chip application-chip-${application.status}`}
                  >
                    {t(application.status)}
                  </span>
                  <h3>{application.organizationName}</h3>
                  <p>
                    {application.registrationNumber} · {application.email}
                  </p>
                </div>
                <time>{formatDateTime(application.createdAt, language)}</time>
              </header>
              <dl className="contractor-application-details">
                <div>
                  <dt>{t("Contact person")}</dt>
                  <dd>{application.contactPerson}</dd>
                </div>
                <div>
                  <dt>{t("Phone number")}</dt>
                  <dd>{application.phone}</dd>
                </div>
                <div>
                  <dt>{t("Price per kilogram")}</dt>
                  <dd>{application.pricePerKg}</dd>
                </div>
                <div>
                  <dt>{t("Price per 100 km")}</dt>
                  <dd>{application.pricePer100Km}</dd>
                </div>
              </dl>
              <div className="contractor-application-columns">
                <div>
                  <strong>{t("Transport routes")}</strong>
                  {application.routes.map((route) => (
                    <span key={`${route.originCity}-${route.destinationCity}`}>
                      {route.originCity} → {route.destinationCity}
                    </span>
                  ))}
                </div>
                <div>
                  <strong>{t("Trips")}</strong>
                  {application.scheduleRows.map((row, index) => (
                    <span
                      key={`${row.originCity}-${row.destinationCity}-${index}`}
                    >
                      {row.transportType}: {row.originCity} {row.departureDay},{" "}
                      {row.departureTime} → {row.destinationCity}{" "}
                      {row.arrivalDay}, {row.arrivalTime} (
                      {t(
                        row.arrivalInCurrentMonth
                          ? "current month"
                          : "next month",
                      )}
                      ) · {row.distanceKm} km ·{" "}
                      {formatWeight(row.maxWeightGrams, language)}
                    </span>
                  ))}
                </div>
              </div>
              {application.reviewComment && (
                <Feedback
                  tone={application.status === "rejected" ? "error" : "info"}
                >
                  {application.reviewComment}
                </Feedback>
              )}
              <div className="admin-card-actions">
                <Button
                  variant="secondary"
                  onClick={() =>
                    void download(
                      `/admin/contractors/applications/${application.id}/schedule`,
                    ).then((file) =>
                      saveDownloadedFile(file, application.scheduleFileName),
                    )
                  }
                >
                  {t("Download schedule")}
                </Button>
                {application.status === "pending" && (
                  <>
                    <Button
                      loading={
                        busy === `applications:${application.id}:approve`
                      }
                      onClick={() =>
                        void decide("applications", application.id, "approve")
                      }
                    >
                      {t("Approve")}
                    </Button>
                    <Button
                      variant="danger"
                      loading={busy === `applications:${application.id}:reject`}
                      onClick={() =>
                        void decide("applications", application.id, "reject")
                      }
                    >
                      {t("Reject")}
                    </Button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {view === "tariffs" && (
        <div className="contractor-admin-list">
          {!loading && tariffs.length === 0 && (
            <div className="admin-empty">{t("No tariff requests found.")}</div>
          )}
          {tariffs.map((requestItem) => (
            <article className="contractor-tariff-request" key={requestItem.id}>
              <header>
                <div>
                  <span
                    className={`carrier-chip application-chip-${requestItem.status}`}
                  >
                    {t(requestItem.status)}
                  </span>
                  <h3>
                    {requestItem.contractor?.organizationName ??
                      t("Contractor")}
                  </h3>
                  <p>{formatDateTime(requestItem.createdAt, language)}</p>
                </div>
              </header>
              <div className="contractor-tariff-comparison">
                <div>
                  <span>{t("Price per kilogram")}</span>
                  <strong>{requestItem.proposedPricePerKg}</strong>
                </div>
                <div>
                  <span>{t("Price per 100 km")}</span>
                  <strong>{requestItem.proposedPricePer100Km}</strong>
                </div>
              </div>
              {requestItem.reviewComment && (
                <Feedback
                  tone={requestItem.status === "rejected" ? "error" : "info"}
                >
                  {requestItem.reviewComment}
                </Feedback>
              )}
              {requestItem.status === "pending" && (
                <div className="admin-card-actions">
                  <Button
                    loading={
                      busy ===
                      `tariff-change-requests:${requestItem.id}:approve`
                    }
                    onClick={() =>
                      void decide(
                        "tariff-change-requests",
                        requestItem.id,
                        "approve",
                      )
                    }
                  >
                    {t("Approve")}
                  </Button>
                  <Button
                    variant="danger"
                    loading={
                      busy === `tariff-change-requests:${requestItem.id}:reject`
                    }
                    onClick={() =>
                      void decide(
                        "tariff-change-requests",
                        requestItem.id,
                        "reject",
                      )
                    }
                  >
                    {t("Reject")}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
