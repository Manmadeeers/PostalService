import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { PackageIcon } from "../components/Icons";
import { SelectField } from "../components/SelectField";
import { useI18n } from "../i18n/I18nContext";
import { getErrorMessage } from "../lib/api";
import {
  formatDateTime,
  formatWeight,
  statusLabel,
} from "../postal-items/types";
import {
  carrierStatusLabel,
  type CarrierStatus,
  type ContractorFlightOption,
  type ContractorParcel,
} from "./types";

const STATUSES: CarrierStatus[] = [
  "awaiting_handover",
  "accepted",
  "in_transit",
  "delivered",
  "cancelled",
];

export function ContractorParcelsPanel({
  request,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}) {
  const { language, t } = useI18n();
  const [draftStatus, setDraftStatus] = useState("");
  const [draftFlight, setDraftFlight] = useState("");
  const [status, setStatus] = useState("");
  const [flightId, setFlightId] = useState("");
  const [items, setItems] = useState<ContractorParcel[]>([]);
  const [flights, setFlights] = useState<ContractorFlightOption[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "12" });
      if (status) params.set("status", status);
      if (flightId) params.set("flightId", flightId);
      const parcelResult = await request<{
        items: ContractorParcel[];
        flightOptions: ContractorFlightOption[];
        pagination: { pages: number; total: number };
      }>(`/contractors/postal-items?${params.toString()}`);
      setItems(parcelResult.items);
      setPages(parcelResult.pagination.pages);
      setTotal(parcelResult.pagination.total);
      setFlights(parcelResult.flightOptions);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [flightId, page, request, status, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setStatus(draftStatus);
    setFlightId(draftFlight);
  };

  return (
    <section
      className="postal-panel"
      aria-labelledby="contractor-parcels-title"
    >
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("Carrier assignments")}</span>
          <h2 id="contractor-parcels-title">{t("Assigned parcels")}</h2>
          <p>
            {t(
              "Review planned, accepted, in-transit, and completed transport assignments.",
            )}
          </p>
        </div>
        <Button
          variant="secondary"
          loading={loading}
          onClick={() => void load()}
        >
          {t("Refresh")}
        </Button>
      </header>
      <form className="contractor-filters" onSubmit={apply}>
        <SelectField
          label="Carrier status"
          value={draftStatus}
          onChange={(event) => setDraftStatus(event.target.value)}
        >
          <option value="">{t("All statuses")}</option>
          {STATUSES.map((value) => (
            <option value={value} key={value}>
              {t(carrierStatusLabel(value))}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Trip"
          value={draftFlight}
          onChange={(event) => setDraftFlight(event.target.value)}
        >
          <option value="">{t("All trips")}</option>
          {flights.map((flight) => (
            <option value={flight.id} key={flight.id}>
              {flight.flightNumber} · {flight.originCity} →{" "}
              {flight.destinationCity}
            </option>
          ))}
        </SelectField>
        <div className="postal-filter-actions">
          <Button type="submit">{t("Apply")}</Button>
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              setDraftStatus("");
              setDraftFlight("");
              setStatus("");
              setFlightId("");
              setPage(1);
            }}
          >
            {t("Clear")}
          </Button>
        </div>
      </form>
      {error && <Feedback tone="error">{error}</Feedback>}
      {!loading && !error && items.length === 0 && (
        <div className="postal-empty">
          <PackageIcon />
          <strong>{t("No assigned parcels")}</strong>
          <p>{t("No parcels match the selected filters.")}</p>
        </div>
      )}
      <div className="contractor-parcel-grid">
        {items.map((item) => (
          <article className="contractor-parcel-card" key={item.id}>
            <header>
              <span
                className={`carrier-chip carrier-chip-${item.carrierStatus}`}
              >
                {t(carrierStatusLabel(item.carrierStatus))}
              </span>
              <span className="postal-scope-chip">{item.flightNumber}</span>
            </header>
            <div className="postal-item-number">
              <PackageIcon />
              <div>
                <span>{t("Tracking number")}</span>
                <h3>{item.trackingNumber}</h3>
              </div>
            </div>
            <div className="postal-card-route">
              <span>{item.originCity ?? "—"}</span>
              <span aria-hidden="true" />
              <span>{item.destinationCity ?? "—"}</span>
            </div>
            <dl className="postal-card-details">
              <div>
                <dt>{t("Weight")}</dt>
                <dd>{formatWeight(Number(item.weightGrams), language)}</dd>
              </div>
              <div>
                <dt>{t("Reward")}</dt>
                <dd>{item.reward}</dd>
              </div>
              <div>
                <dt>{t("Postal status")}</dt>
                <dd>{t(statusLabel(item.postalStatus))}</dd>
              </div>
              <div>
                <dt>{t("Departure")}</dt>
                <dd>{formatDateTime(item.departureAt, language)}</dd>
              </div>
              <div>
                <dt>{t("Arrival")}</dt>
                <dd>{formatDateTime(item.arrivalAt, language)}</dd>
              </div>
              <div>
                <dt>{t("Estimated delivery")}</dt>
                <dd>{formatDateTime(item.estimatedDeliveryAt, language)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      {pages > 1 && (
        <nav
          className="postal-pagination"
          aria-label={t("Assigned parcel pages")}
        >
          <Button
            variant="secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("Previous")}
          </Button>
          <span>
            {t("Page {page} of {pages} · {total} items", {
              page,
              pages,
              total,
            })}
          </span>
          <Button
            variant="secondary"
            disabled={page >= pages || loading}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("Next")}
          </Button>
        </nav>
      )}
    </section>
  );
}
