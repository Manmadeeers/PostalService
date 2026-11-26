import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { KeyIcon, MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";

export function ForgotPasswordPage() {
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
      setMessage(result.message);
    } catch (caught) {
      setError(getErrorMessage(caught));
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
          eyebrow="Check your inbox"
          title="Reset link requested"
          description={message}
        />
        <Feedback tone="info">
          For your security, the link is time-limited and can only be used once.
        </Feedback>
        <AppLink to="/login" className="button button-primary button-full">
          Back to sign in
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
        eyebrow="Account recovery"
        title="Forgot your password?"
        description="Enter your account email and we’ll send you a secure link to choose a new password."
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
          Send reset link
        </Button>
      </form>
      <FormFooter>
        Remembered it? <AppLink to="/login">Back to sign in</AppLink>
      </FormFooter>
    </div>
  );
}
