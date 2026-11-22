import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { CheckIcon, KeyIcon } from "../components/Icons";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";

export function ResetPasswordPage({ search }: { search: string }) {
  const token = new URLSearchParams(search).get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(
    token ? "" : "This password reset link is incomplete.",
  );
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!token) {
      setError("This password reset link is incomplete.");
      return;
    }
    if (password.length < 12) {
      setError("Choose a password with at least 12 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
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
      setError(getErrorMessage(caught));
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
          eyebrow="Password updated"
          title="Your account is secure"
          description="Your password has been reset and existing sessions have been signed out."
        />
        <AppLink to="/login" className="button button-primary button-full">
          Sign in with new password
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
        eyebrow="Secure reset"
        title="Choose a new password"
        description="Create a strong password you haven’t used for this account before."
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
              ? "Passwords do not match."
              : undefined
          }
          required
        />
        <Button type="submit" fullWidth loading={submitting} disabled={!token}>
          Reset password
        </Button>
      </form>
    </div>
  );
}
