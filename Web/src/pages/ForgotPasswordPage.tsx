import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { KeyIcon, MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await apiRequest<{ message: string }>(
        "/auth/forgot-password",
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

  if (message) {
    return (
      <div className="form-card centered-card">
        <div className="status-illustration">
          <MailIcon />
        </div>
        <FormHeader
          eyebrow="Password reset"
          title="Check your email"
          description={message}
        />
        <Feedback tone="info">
          {t("The reset link is time-limited and can only be used once.")}
        </Feedback>
        <AppLink to="/login" className="button button-primary button-full">
          {t("Back to sign in")}
        </AppLink>
      </div>
    );
  }

  return (
    <div className="form-card">
      <div className="status-illustration small">
        <KeyIcon />
      </div>
      <FormHeader
        eyebrow="Password reset"
        title="Reset your password"
        description="Enter your account email to receive a reset link."
      />
      <form className="auth-form" onSubmit={submit}>
        {error && <Feedback tone="error">{error}</Feedback>}
        <FormField
          label="Email address"
          icon="mail"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Button type="submit" fullWidth loading={submitting}>
          {t("Send reset link")}
        </Button>
      </form>
      <FormFooter>
        <AppLink to="/login">{t("Back to sign in")}</AppLink>
      </FormFooter>
    </div>
  );
}
