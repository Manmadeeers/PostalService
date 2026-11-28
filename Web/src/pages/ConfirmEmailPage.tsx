import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { CheckIcon, MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";

type State = "loading" | "success" | "error";

export function ConfirmEmailPage({ search }: { search: string }) {
  const { t } = useI18n();
  const token = new URLSearchParams(search).get("token");
  const [state, setState] = useState<State>(token ? "loading" : "error");
  const [error, setError] = useState(
    token ? "" : t("This verification link is incomplete."),
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{ message: string }>("/auth/confirm-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then(() => setState("success"))
      .catch((caught) => {
        setError(t(getErrorMessage(caught)));
        setState("error");
      });
  }, [token]);

  return (
    <div className="form-card centered-card">
      <div
        className={`status-illustration ${state === "success" ? "success" : ""}`}
      >
        {state === "success" ? <CheckIcon /> : <MailIcon />}
      </div>
      {state === "loading" && (
        <>
          <FormHeader
            eyebrow="Email verification"
            title="Confirming your email"
            description="Please wait while the verification link is checked."
          />
          <div className="large-loader" aria-label={t("Confirming email")} />
        </>
      )}
      {state === "success" && (
        <>
          <FormHeader
            eyebrow="Email verification"
            title="Email confirmed"
            description="You can now sign in."
          />
          <AppLink to="/login" className="button button-primary button-full">
            {t("Continue to sign in")}
          </AppLink>
        </>
      )}
      {state === "error" && (
        <>
          <FormHeader
            eyebrow="Email verification"
            title="Link unavailable"
            description="The link may have expired or already been replaced."
          />
          <Feedback tone="error">{error}</Feedback>
          <div className="stack-actions">
            <AppLink
              to="/verify-email"
              className="button button-primary button-full"
            >
              {t("Request a new link")}
            </AppLink>
            <Button
              variant="quiet"
              fullWidth
              onClick={() => window.location.reload()}
            >
              {t("Try this link again")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
