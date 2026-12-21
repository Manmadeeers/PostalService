import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { TruckIcon } from "../components/Icons";
import { SelectField } from "../components/SelectField";
import { useI18n } from "../i18n/I18nContext";
import {
  getErrorMessage,
  saveDownloadedFile,
  type DownloadedFile,
} from "../lib/api";
import { formatDateTime, formatWeight } from "../postal-items/types";
import {
  flightStatusLabel,
  type ContractorFlight,
  type FlightStatus,
} from "./types";
import {
  getMissingRouteOfficeCities,
  type MissingRouteOfficeCity,
  MissingRouteOfficesDialog,
} from "./MissingRouteOfficesDialog";
import { getScheduleUploadErrorMessage } from "./schedule-errors";

const FLIGHT_STATUSES: FlightStatus[] = [
  "scheduled",
  "in_transit",
  "completed",
  "cancelled",
];

interface FlightEdit {
  transportType: string;
  departureAt: string;
  arrivalAt: string;
  distanceKm: string;
  maxWeightKg: string;
}

function localDateTime(value: string) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function ContractorFlightsPanel({
  request,
  download,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  download(path: string): Promise<DownloadedFile>;
}) {
  const { language, t } = useI18n();
  const [status, setStatus] = useState("");
  const [flights, setFlights] = useState<ContractorFlight[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState("");
  const [edit, setEdit] = useState<FlightEdit | null>(null);
  const [schedule, setSchedule] = useState<File | null>(null);
  const [missingOfficeCities, setMissingOfficeCities] = useState<MissingRouteOfficeCity[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = status ? `?status=${status}&limit=100` : "?limit=100";
      const result = await request<{ flights: ContractorFlight[] }>(
        `/contractors/flights${query}`,
      );
      setFlights(result.flights);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [request, status, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const mutate = async (
    key: string,
    action: () => Promise<unknown>,
    success: string,
    onError?: (error: unknown) => boolean,
  ) => {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(t(success));
      setEditingId("");
      setEdit(null);
      await load();
      return true;
    } catch (caught) {
      if (!onError?.(caught)) {
        setError(t(getErrorMessage(caught)));
      }
      return false;
    } finally {
      setBusy("");
    }
  };

  const beginEdit = (flight: ContractorFlight) => {
    setEditingId(flight.id);
    setEdit({
      transportType: flight.transportType,
      departureAt: localDateTime(flight.departureAt),
      arrivalAt: localDateTime(flight.arrivalAt),
      distanceKm: String(flight.distanceKm),
      maxWeightKg: String(flight.maxWeightGrams / 1000),
    });
  };

  const saveFlight = (flight: ContractorFlight) => {
    if (!edit) return;
    void mutate(
      `${flight.id}:save`,
      () =>
        request(`/contractors/flights/${flight.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            transportType: edit.transportType,
            departureAt: new Date(edit.departureAt).toISOString(),
            arrivalAt: new Date(edit.arrivalAt).toISOString(),
            distanceKm: Number(edit.distanceKm),
            maxWeightGrams: Math.round(Number(edit.maxWeightKg) * 1000),
          }),
        }),
      "Trip updated.",
    );
  };

  const replaceSchedule = async (event: FormEvent) => {
    event.preventDefault();
    if (!schedule) {
      setError(t("Select an XLSX schedule file."));
      return;
    }
    const form = new FormData();
    form.append("schedule", schedule);
    const replaced = await mutate(
      "schedule",
      () => request("/contractors/schedule", { method: "PUT", body: form }),
      "Schedule replaced and affected parcels reassigned.",
      (caught) => {
        const missingCities = getMissingRouteOfficeCities(caught);
        if (missingCities) {
          setMissingOfficeCities(missingCities);
        } else {
          setError(getScheduleUploadErrorMessage(caught, t));
        }
        return true;
      },
    );
    if (replaced) setSchedule(null);
  };

  return (
    <section
      className="postal-panel"
      aria-labelledby="contractor-flights-title"
    >
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("Transport schedule")}</span>
          <h2 id="contractor-flights-title">{t("Trips")}</h2>
          <p>
            {t("Manage upcoming trips and monitor accepted cargo capacity.")}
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
      <div className="contractor-flight-toolbar">
        <SelectField
          label="Trip status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">{t("All statuses")}</option>
          {FLIGHT_STATUSES.map((value) => (
            <option value={value} key={value}>
              {t(flightStatusLabel(value))}
            </option>
          ))}
        </SelectField>
        <form
          className="contractor-schedule-replace"
          onSubmit={replaceSchedule}
        >
          <label>
            <span>{t("Replace regular schedule")}</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => setSchedule(event.target.files?.[0] ?? null)}
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              void download("/contractors/schedule-template").then((file) =>
                saveDownloadedFile(file, "contractor-schedule-template.xlsx"),
              )
            }
          >
            {t("Template")}
          </Button>
          <Button
            type="submit"
            loading={busy === "schedule"}
            disabled={!schedule}
          >
            {t("Upload schedule")}
          </Button>
        </form>
      </div>
      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}
      {!loading && flights.length === 0 && (
        <div className="postal-empty">
          <TruckIcon />
          <strong>{t("No trips found")}</strong>
          <p>{t("No trips match the selected status.")}</p>
        </div>
      )}
      <div className="contractor-flight-grid">
        {flights.map((flight) => {
          const capacity =
            flight.maxWeightGrams === 0
              ? 0
              : Math.min(
                  100,
                  (flight.occupiedWeightGrams / flight.maxWeightGrams) * 100,
                );
          return (
            <article className="contractor-flight-card" key={flight.id}>
              <header>
                <div>
                  <span className={`carrier-chip flight-chip-${flight.status}`}>
                    {t(flightStatusLabel(flight.status))}
                  </span>
                  <h3>{flight.flightNumber}</h3>
                  <p>{flight.transportType}</p>
                </div>
                <TruckIcon />
              </header>
              <div className="contractor-flight-route">
                <strong>{flight.originCity}</strong>
                <span>→</span>
                <strong>{flight.destinationCity}</strong>
              </div>
              <dl className="postal-card-details">
                <div>
                  <dt>{t("Departure")}</dt>
                  <dd>{formatDateTime(flight.departureAt, language)}</dd>
                </div>
                <div>
                  <dt>{t("Arrival")}</dt>
                  <dd>{formatDateTime(flight.arrivalAt, language)}</dd>
                </div>
                <div>
                  <dt>{t("Arrival month")}</dt>
                  <dd>{flight.arrivalMonth}</dd>
                </div>
                <div>
                  <dt>{t("Distance")}</dt>
                  <dd>{flight.distanceKm} km</dd>
                </div>
                <div>
                  <dt>{t("Parcels")}</dt>
                  <dd>{flight.parcelCount}</dd>
                </div>
              </dl>
              <div className="contractor-capacity">
                <div>
                  <span>{t("Accepted cargo")}</span>
                  <strong>
                    {formatWeight(flight.occupiedWeightGrams, language)} /{" "}
                    {formatWeight(flight.maxWeightGrams, language)}
                  </strong>
                </div>
                <div className="contractor-capacity-bar">
                  <span style={{ width: `${capacity}%` }} />
                </div>
                <small>
                  {t("Free: {weight}", {
                    weight: formatWeight(flight.freeWeightGrams, language),
                  })}
                </small>
              </div>
              {editingId === flight.id && edit ? (
                <div className="contractor-flight-edit">
                  <FormField
                    label="Transport type"
                    value={edit.transportType}
                    onChange={(event) =>
                      setEdit({ ...edit, transportType: event.target.value })
                    }
                  />
                  <FormField
                    label="Departure"
                    type="datetime-local"
                    value={edit.departureAt}
                    onChange={(event) =>
                      setEdit({ ...edit, departureAt: event.target.value })
                    }
                  />
                  <FormField
                    label="Arrival"
                    type="datetime-local"
                    value={edit.arrivalAt}
                    onChange={(event) =>
                      setEdit({ ...edit, arrivalAt: event.target.value })
                    }
                  />
                  <FormField
                    label="Distance, km"
                    type="number"
                    min="1"
                    value={edit.distanceKm}
                    onChange={(event) =>
                      setEdit({ ...edit, distanceKm: event.target.value })
                    }
                  />
                  <FormField
                    label="Maximum weight, kg"
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={edit.maxWeightKg}
                    onChange={(event) =>
                      setEdit({ ...edit, maxWeightKg: event.target.value })
                    }
                  />
                  <div className="admin-card-actions">
                    <Button
                      loading={busy === `${flight.id}:save`}
                      onClick={() => saveFlight(flight)}
                    >
                      {t("Save changes")}
                    </Button>
                    <Button
                      variant="quiet"
                      onClick={() => {
                        setEditingId("");
                        setEdit(null);
                      }}
                    >
                      {t("Cancel")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="contractor-flight-actions">
                  {flight.status === "scheduled" && (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => beginEdit(flight)}
                      >
                        {t("Edit")}
                      </Button>
                      <Button
                        disabled={
                          new Date(flight.departureAt).getTime() > Date.now()
                        }
                        loading={busy === `${flight.id}:start`}
                        onClick={() =>
                          void mutate(
                            `${flight.id}:start`,
                            () =>
                              request(
                                `/contractors/flights/${flight.id}/start`,
                                { method: "POST" },
                              ),
                            "Trip started.",
                          )
                        }
                      >
                        {t("Start trip")}
                      </Button>
                      <Button
                        variant="danger"
                        loading={busy === `${flight.id}:cancel`}
                        onClick={() => {
                          if (
                            window.confirm(
                              t(
                                "Cancel trip {number} and reassign its parcels?",
                                { number: flight.flightNumber },
                              ),
                            )
                          ) {
                            void mutate(
                              `${flight.id}:cancel`,
                              () =>
                                request(`/contractors/flights/${flight.id}`, {
                                  method: "DELETE",
                                }),
                              "Trip cancelled and parcels reassigned.",
                            );
                          }
                        }}
                      >
                        {t("Cancel")}
                      </Button>
                    </>
                  )}
                  {flight.status === "in_transit" && (
                    <Button
                      disabled={
                        new Date(flight.arrivalAt).getTime() > Date.now()
                      }
                      loading={busy === `${flight.id}:complete`}
                      onClick={() =>
                        void mutate(
                          `${flight.id}:complete`,
                          () =>
                            request(
                              `/contractors/flights/${flight.id}/complete`,
                              { method: "POST" },
                            ),
                          "Trip completed.",
                        )
                      }
                    >
                      {t("Complete trip")}
                    </Button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <MissingRouteOfficesDialog
        cities={missingOfficeCities}
        onClose={() => setMissingOfficeCities([])}
      />
    </section>
  );
}
