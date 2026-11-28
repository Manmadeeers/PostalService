import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { CheckIcon, KeyIcon } from "../components/Icons";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";

export function ResetPasswordPage({ search }: { search: string }) {
  const { t } = useI18n();
  const token = new URLSearchParams(search).get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(
    token ? "" : t("This password reset link is incomplete."),
  );
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!token) {
      setError(t("This password reset link is incomplete."));
      return;
    }
    if (password.length < 12) {
      setError(t("Choose a password with at least 12 characters."));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("The passwords do not match."));
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword: password }),
      });
      setSuccess(true);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="form-card centered-card">
        <div className="status-illustration success">
          <CheckIcon />
        </div>
        <FormHeader
          eyebrow="Password reset"
          title="Password changed"
          description="Your password has been reset and existing sessions have been signed out."
        />
        <AppLink to="/login" className="button button-primary button-full">
          {t("Sign in with new password")}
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
        title="Set a new password"
        description="Use at least 12 characters."
      />
      <form className="auth-form" onSubmit={submit}>
        {error && <Feedback tone="error">{error}</Feedback>}
        <FormField
          label="New password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter a new password"
          disabled={!token}
          required
        />
        <PasswordChecklist password={password} />
        <FormField
          label="Confirm new password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Repeat your new password"
          disabled={!token}
          error={
            confirmPassword && confirmPassword !== password
              ? t("Passwords do not match.")
              : undefined
          }
          required
        />
        <Button type="submit" fullWidth loading={submitting} disabled={!token}>
          {t("Reset password")}
        </Button>
      </form>
    </div>
  );
}
