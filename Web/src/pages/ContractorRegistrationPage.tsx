import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { useI18n } from "../i18n/I18nContext";
import {
  apiPublicFileRequest,
  apiRequest,
  getErrorMessage,
  saveDownloadedFile,
} from "../lib/api";
import { AppLink } from "../lib/navigation";
import type { ContractorApplication } from "../contractor/types";
import {
  getMissingRouteOfficeCities,
  MissingRouteOfficesDialog,
} from "../contractor/MissingRouteOfficesDialog";

interface RouteDraft {
  originCity: string;
  destinationCity: string;
}

export function ContractorRegistrationPage() {
  const { t } = useI18n();
  const [organizationName, setOrganizationName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pricePerKg, setPricePerKg] = useState("");
  const [pricePer100Km, setPricePer100Km] = useState("");
  const [routes, setRoutes] = useState<RouteDraft[]>([
    { originCity: "", destinationCity: "" },
  ]);
  const [schedule, setSchedule] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [missingOfficeCities, setMissingOfficeCities] = useState<string[]>([]);
  const [application, setApplication] = useState<ContractorApplication | null>(
    null,
  );

  const downloadTemplate = async () => {
    setDownloading(true);
    setError("");
    try {
      saveDownloadedFile(
        await apiPublicFileRequest("/contractors/schedule-template"),
        "contractor-schedule-template.xlsx",
      );
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setDownloading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 12) {
      setError(t("Choose a password with at least 12 characters."));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("The passwords do not match."));
      return;
    }
    if (!schedule) {
      setError(t("Attach a completed XLSX schedule."));
      return;
    }
    if (
      routes.some(
        (route) =>
          !route.originCity.trim() ||
          !route.destinationCity.trim() ||
          route.originCity.trim().toLocaleLowerCase() ===
            route.destinationCity.trim().toLocaleLowerCase(),
      )
    ) {
      setError(
        t("Enter different origin and destination cities for every route."),
      );
      return;
    }
    const form = new FormData();
    form.append("organizationName", organizationName);
    form.append("registrationNumber", registrationNumber);
    form.append("contactPerson", contactPerson);
    form.append("email", email);
    form.append("phone", phone);
    form.append("password", password);
    form.append("pricePerKg", pricePerKg);
    form.append("pricePer100Km", pricePer100Km);
    form.append(
      "routes",
      JSON.stringify(
        routes.map((route) => ({
          originCity: route.originCity.trim(),
          destinationCity: route.destinationCity.trim(),
        })),
      ),
    );
    form.append("schedule", schedule);
    setSubmitting(true);
    try {
      const result = await apiRequest<{ application: ContractorApplication }>(
        "/contractors/applications",
        { method: "POST", body: form },
      );
      setApplication(result.application);
    } catch (caught) {
      const missingCities = getMissingRouteOfficeCities(caught);
      if (missingCities) {
        setMissingOfficeCities(missingCities);
      } else {
        setError(t(getErrorMessage(caught)));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (application) {
    return (
      <div className="form-card form-card-wide contractor-registration-success">
        <FormHeader
          eyebrow="Application received"
          title="Registration is under review"
          description="An administrator will review your organization, tariffs, and schedule. You can sign in after approval."
        />
        <div className="contractor-application-reference">
          <span>{t("Application number")}</span>
          <strong>{application.id}</strong>
          <p>{application.organizationName}</p>
        </div>
        <AppLink to="/login" className="button button-primary button-full">
          {t("Return to sign in")}
        </AppLink>
      </div>
    );
  }

  return (
    <div className="form-card contractor-registration-card">
      <FormHeader
        eyebrow="Carrier partnership"
        title="Register a contractor"
        description="Submit your organization, routes, tariffs, and regular transport schedule for review. Declared routes must match the XLSX schedule."
      />
      <form
        className="auth-form contractor-registration-form"
        onSubmit={submit}
      >
        {error && <Feedback tone="error">{error}</Feedback>}
        <fieldset>
          <legend>{t("Organization")}</legend>
          <div className="contractor-form-grid">
            <FormField
              label="Organization name"
              value={organizationName}
              maxLength={200}
              onChange={(event) => setOrganizationName(event.target.value)}
              required
            />
            <FormField
              label="Registration number"
              value={registrationNumber}
              maxLength={100}
              onChange={(event) => setRegistrationNumber(event.target.value)}
              required
            />
            <FormField
              label="Contact person"
              icon="user"
              value={contactPerson}
              maxLength={200}
              onChange={(event) => setContactPerson(event.target.value)}
              required
            />
            <FormField
              label="Phone number"
              icon="phone"
              type="tel"
              value={phone}
              maxLength={32}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Account access")}</legend>
          <div className="contractor-form-grid">
            <FormField
              label="Email address"
              icon="mail"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <FormField
              label="Password"
              icon="lock"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <div className="contractor-password-checklist">
              <PasswordChecklist password={password} />
            </div>
            <FormField
              label="Confirm password"
              icon="lock"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              error={
                confirmPassword && confirmPassword !== password
                  ? t("Passwords do not match.")
                  : undefined
              }
              required
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Tariffs")}</legend>
          <div className="contractor-form-grid">
            <FormField
              label="Price per kilogram"
              type="number"
              min="0.01"
              step="0.01"
              value={pricePerKg}
              onChange={(event) => setPricePerKg(event.target.value)}
              required
            />
            <FormField
              label="Price per 100 km"
              type="number"
              min="0.01"
              step="0.01"
              value={pricePer100Km}
              onChange={(event) => setPricePer100Km(event.target.value)}
              required
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Transport routes")}</legend>
          <p className="field-hint">
            {t("Declared routes must match the routes in the XLSX schedule.")}
          </p>
          <div className="contractor-route-editor">
            {routes.map((route, index) => (
              <div className="contractor-form-grid" key={index}>
                <FormField
                  label="Origin city"
                  value={route.originCity}
                  maxLength={120}
                  onChange={(event) =>
                    setRoutes((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, originCity: event.target.value }
                          : item,
                      ),
                    )
                  }
                  required
                />
                <FormField
                  label="Destination city"
                  value={route.destinationCity}
                  maxLength={120}
                  onChange={(event) =>
                    setRoutes((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, destinationCity: event.target.value }
                          : item,
                      ),
                    )
                  }
                  required
                />
                {routes.length > 1 && (
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() =>
                      setRoutes((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                  >
                    {t("Remove")}
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                setRoutes((current) => [
                  ...current,
                  { originCity: "", destinationCity: "" },
                ])
              }
            >
              {t("Add route")}
            </Button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Regular schedule")}</legend>
          <div className="contractor-schedule-upload">
            <div>
              <strong>{t("XLSX schedule")}</strong>
              <p>
                {t(
                  "Download the template, add your recurring trips, and attach the completed file.",
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={downloading}
              onClick={() => void downloadTemplate()}
            >
              {t("Download template")}
            </Button>
            <label className="contractor-file-field">
              <span>{t("Schedule file")}</span>
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) =>
                  setSchedule(event.target.files?.[0] ?? null)
                }
                required
              />
              <small>{schedule?.name ?? t("No file selected")}</small>
            </label>
          </div>
        </fieldset>
        <Button type="submit" fullWidth loading={submitting}>
          {t("Submit application")}
        </Button>
      </form>
      <FormFooter>
        {t("Already approved?")} <AppLink to="/login">{t("Sign in")}</AppLink>
      </FormFooter>
      <MissingRouteOfficesDialog
        cities={missingOfficeCities}
        onClose={() => setMissingOfficeCities([])}
      />
    </div>
  );
}
