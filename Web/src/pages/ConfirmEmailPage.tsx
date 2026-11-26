import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { CheckIcon, MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";

type State = "loading" | "success" | "error";

export function ConfirmEmailPage({ search }: { search: string }) {
  const token = new URLSearchParams(search).get("token");
  const [state, setState] = useState<State>(token ? "loading" : "error");
  const [error, setError] = useState(
    token ? "" : "This verification link is incomplete.",
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{ message: string }>("/auth/confirm-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then(() => setState("success"))
      .catch((caught) => {
        setError(getErrorMessage(caught));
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
            eyebrow="One moment"
            title="Confirming your email"
            description="We’re securely validating your verification link."
          />
          <div className="large-loader" aria-label="Confirming email" />
        </>
      )}
      {state === "success" && (
        <>
          <FormHeader
            eyebrow="Email confirmed"
            title="You’re ready to go"
            description="Your Postal Service account is active. Sign in to continue."
          />
          <AppLink to="/login" className="button button-primary button-full">
            Continue to sign in
          </AppLink>
        </>
      )}
      {state === "error" && (
        <>
          <FormHeader
            eyebrow="Link unavailable"
            title="We couldn’t confirm your email"
            description="The link may have expired or already been replaced."
          />
          <Feedback tone="error">{error}</Feedback>
          <div className="stack-actions">
            <AppLink
              to="/verify-email"
              className="button button-primary button-full"
            >
              Request a new link
            </AppLink>
            <Button
              variant="quiet"
              fullWidth
              onClick={() => window.location.reload()}
            >
              Try this link again
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
