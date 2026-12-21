import { useEffect } from "react";
import { Button } from "../components/Button";
import { useI18n } from "../i18n/I18nContext";
import { ApiError } from "../lib/api";

export interface MissingRouteOfficeCity {
  city: string;
  direction: "departure" | "arrival" | null;
}

export function getMissingRouteOfficeCities(error: unknown): MissingRouteOfficeCity[] | null {
  if (
    !(error instanceof ApiError) ||
    error.code !== "ROUTE_CITY_HAS_NO_POST_OFFICE" ||
    !error.details ||
    typeof error.details !== "object"
  ) {
    return null;
  }
  const { missingRouteCities, missingCities } = error.details as {
    missingRouteCities?: unknown;
    missingCities?: unknown;
  };
  if (
    Array.isArray(missingRouteCities) &&
    missingRouteCities.length > 0 &&
    missingRouteCities.every(
      (entry): entry is MissingRouteOfficeCity =>
        Boolean(entry) &&
        typeof entry.city === "string" &&
        (entry.direction === "departure" || entry.direction === "arrival"),
    )
  ) {
    return missingRouteCities;
  }
  return Array.isArray(missingCities) &&
    missingCities.length > 0 &&
    missingCities.every((city): city is string => typeof city === "string")
    ? missingCities.map((city) => ({ city, direction: null }))
    : null;
}

export function MissingRouteOfficesDialog({
  cities,
  onClose,
}: {
  cities: MissingRouteOfficeCity[];
  onClose(): void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    if (cities.length === 0) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [cities.length, onClose]);

  if (cities.length === 0) return null;

  return (
    <div
      className="postal-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="postal-dialog contractor-route-office-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-offices-required-title"
        aria-describedby="route-offices-required-description"
      >
        <header className="postal-dialog-header">
          <div>
            <span className="form-eyebrow">{t("Route unavailable")}</span>
            <h2 id="route-offices-required-title">
              {t("Post offices required")}
            </h2>
          </div>
        </header>
        <p id="route-offices-required-description">
          {t(
            "This route cannot be created because there are no post offices in the following cities:",
          )}
        </p>
        <ul className="contractor-route-missing-cities">
          {cities.map(({ city, direction }) => (
            <li key={JSON.stringify([city, direction])}>
              {t(
                direction === "departure"
                  ? "There are no registered post offices in the departure city {city}."
                  : direction === "arrival"
                    ? "There are no registered post offices in the arrival city {city}."
                    : "There are no registered post offices in the city {city}.",
                { city },
              )}
            </li>
          ))}
        </ul>
        <p>
          {t(
            "Ask an administrator to create a post office in each city, then try again.",
          )}
        </p>
        <div className="contractor-route-office-dialog-actions">
          <Button onClick={onClose}>{t("Close")}</Button>
        </div>
      </section>
    </div>
  );
}
