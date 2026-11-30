import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { useI18n } from "../i18n/I18nContext";
import { getErrorMessage } from "../lib/api";
import type { ContractorProfile } from "./types";

export function ContractorProfilePanel({
  request,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<ContractorProfile | null>(null);
  const [pricePerKg, setPricePerKg] = useState("");
  const [pricePer100Km, setPricePer100Km] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request<{ contractor: ContractorProfile }>(
        "/contractors/profile",
      );
      setProfile(result.contractor);
      setPricePerKg(result.contractor.pricePerKg);
      setPricePer100Km(result.contractor.pricePer100Km);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [request, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitTariffs = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      await request("/contractors/tariff-change-requests", {
        method: "POST",
        body: JSON.stringify({
          pricePerKg: Number(pricePerKg),
          pricePer100Km: Number(pricePer100Km),
        }),
      });
      setMessage(t("Tariff change submitted for approval."));
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className="postal-panel"
      aria-labelledby="contractor-profile-title"
    >
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("Organization profile")}</span>
          <h2 id="contractor-profile-title">{t("Profile and tariffs")}</h2>
          <p>
            {t("Review your registration details and propose tariff changes.")}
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
      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}
      {profile && (
        <div className="contractor-profile-layout">
          <article className="contractor-profile-card">
            <span className="form-eyebrow">{t("Registration details")}</span>
            <h3>{profile.organizationName}</h3>
            <dl>
              <div>
                <dt>{t("Registration number")}</dt>
                <dd>{profile.registrationNumber}</dd>
              </div>
              <div>
                <dt>{t("Contact person")}</dt>
                <dd>{profile.contactPerson}</dd>
              </div>
              <div>
                <dt>{t("Email address")}</dt>
                <dd>{profile.email}</dd>
              </div>
              <div>
                <dt>{t("Phone number")}</dt>
                <dd>{profile.phone}</dd>
              </div>
            </dl>
            <div className="contractor-profile-routes">
              <strong>{t("Served routes")}</strong>
              {profile.routes.map((route) => (
                <span key={`${route.originCity}-${route.destinationCity}`}>
                  {route.originCity} → {route.destinationCity}
                </span>
              ))}
            </div>
          </article>
          <form className="contractor-tariff-card" onSubmit={submitTariffs}>
            <span className="form-eyebrow">{t("Active tariffs")}</span>
            <h3>{t("Request a tariff change")}</h3>
            <p>
              {t(
                "Current tariffs remain active until an administrator approves the request.",
              )}
            </p>
            {profile.pendingTariffRequest && (
              <Feedback tone="info">
                {t(
                  "A tariff request is pending: {kg} per kg and {distance} per 100 km.",
                  {
                    kg: profile.pendingTariffRequest.proposedPricePerKg,
                    distance:
                      profile.pendingTariffRequest.proposedPricePer100Km,
                  },
                )}
              </Feedback>
            )}
            <FormField
              label="Price per kilogram"
              type="number"
              min="0.01"
              step="0.01"
              value={pricePerKg}
              disabled={Boolean(profile.pendingTariffRequest)}
              onChange={(event) => setPricePerKg(event.target.value)}
              required
            />
            <FormField
              label="Price per 100 km"
              type="number"
              min="0.01"
              step="0.01"
              value={pricePer100Km}
              disabled={Boolean(profile.pendingTariffRequest)}
              onChange={(event) => setPricePer100Km(event.target.value)}
              required
            />
            <Button
              type="submit"
              loading={submitting}
              disabled={Boolean(profile.pendingTariffRequest)}
            >
              {t("Submit tariff request")}
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
