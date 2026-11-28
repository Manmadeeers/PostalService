import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";

export function VerifyEmailPage({ search }: { search: string }) {
  const { t } = useI18n();
  const initialEmail = new URLSearchParams(search).get("email") ?? "";
  const [email, setEmail] = useState(initialEmail);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const resend = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const result = await apiRequest<{ message: string }>(
        "/auth/resend-verification-email",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        },
      );
      setMessage(t(result.message));
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-card centered-card">
      <div className="status-illustration">
        <MailIcon />
      </div>
      <FormHeader
        eyebrow="Email verification"
        title="Check your email"
        description={
          initialEmail ? (
            <>
              {t("We sent a verification link to")} <strong>{initialEmail}</strong>.
              {" "}{t("Open it to activate your account.")}
            </>
          ) : (
            t("Open the verification link in your email to activate your account.")
          )
        }
      />
      <div className="instruction-card">
        <span>1</span>
        <p>{t("Open the message from Postal Service.")}</p>
        <span>2</span>
        <p>{t("Select the email verification link.")}</p>
        <span>3</span>
        <p>{t("Return here and sign in.")}</p>
      </div>
      <form className="auth-form compact-form" onSubmit={resend}>
        {message && <Feedback tone="success">{message}</Feedback>}
        {error && <Feedback tone="error">{error}</Feedback>}
        <FormField
          label="Email address"
          icon="mail"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Button variant="secondary" fullWidth loading={submitting}>
          {t("Resend verification email")}
        </Button>
      </form>
      <FormFooter>
        <AppLink to="/login">{t("Back to sign in")}</AppLink>
      </FormFooter>
    </div>
  );
}
