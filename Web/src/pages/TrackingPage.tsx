import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { BuildingIcon, PackageIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { PostalItemStatusBadge } from "../postal-items/PostalItemStatusBadge";
import { TrackingTimeline } from "../postal-items/TrackingTimeline";
import { formatDateTime, type PublicTracking } from "../postal-items/types";
import { useI18n } from "../i18n/I18nContext";

export function TrackingPage({ search }: { search: string }) {
  const { language, t } = useI18n();
  const initialTracking = new URLSearchParams(search).get("tracking") ?? "";
  const [trackingNumber, setTrackingNumber] = useState(initialTracking);
  const [tracking, setTracking] = useState<PublicTracking | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setTracking(null);
    const normalized = trackingNumber.trim().toUpperCase();
    if (!/^PS[A-Z0-9]{12}$/.test(normalized)) {
      setError(
        t(
          "Enter a tracking number in the format PS followed by 12 letters or digits.",
        ),
      );
      return;
    }
    setLoading(true);
    try {
      const result = await apiRequest<{ tracking: PublicTracking }>(
        `/tracking/${encodeURIComponent(normalized)}`,
      );
      setTrackingNumber(normalized);
      setTracking(result.tracking);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-card form-card-wide tracking-page-card">
      <FormHeader
        eyebrow="Public tracking"
        title="Track a postal item"
        description="Enter the tracking number printed on the postal item receipt."
      />
      <form className="tracking-search-form" onSubmit={submit}>
        <FormField
          label="Tracking number"
          value={trackingNumber}
          maxLength={14}
          placeholder="PSXXXXXXXXXXXX"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) =>
            setTrackingNumber(event.target.value.toUpperCase())
          }
          required
        />
        <Button type="submit" loading={loading}>
          {t("Track item")}
        </Button>
      </form>

      {error && <Feedback tone="error">{error}</Feedback>}

      {tracking && (
        <section className="public-tracking-result" aria-live="polite">
          <header>
            <div className="postal-item-number">
              <PackageIcon />
              <div>
                <span>{t(tracking.type.name)}</span>
                <h3>{tracking.trackingNumber}</h3>
              </div>
            </div>
            <PostalItemStatusBadge status={tracking.status} />
          </header>
          <div className="public-tracking-route">
            <BuildingIcon />
            <dl>
              <div>
                <dt>{t("Origin")}</dt>
                <dd>{tracking.originOffice.postIndex}</dd>
              </div>
              {tracking.warehouseOffice && (
                <div>
                  <dt>{t("Warehouse")}</dt>
                  <dd>{tracking.warehouseOffice.postIndex}</dd>
                </div>
              )}
              <div>
                <dt>{t("Current office")}</dt>
                <dd>{tracking.currentOffice.postIndex}</dd>
              </div>
              <div>
                <dt>{t("Destination")}</dt>
                <dd>{tracking.destinationOffice.postIndex}</dd>
              </div>
              <div>
                <dt>{t("Updated")}</dt>
                <dd>{formatDateTime(tracking.updatedAt, language)}</dd>
              </div>
            </dl>
          </div>
          <TrackingTimeline history={tracking.history} />
        </section>
      )}

      <FormFooter>
        <AppLink to="/login">{t("Sign in")}</AppLink>{" "}
        {t("to view postal items linked to your account.")}
      </FormFooter>
    </div>
  );
}
