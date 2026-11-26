import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { MailIcon } from "../components/Icons";
import { apiRequest, getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";

export function VerifyEmailPage({ search }: { search: string }) {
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
      setMessage(result.message);
    } catch (caught) {
      setError(getErrorMessage(caught));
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
              We sent a verification link to <strong>{initialEmail}</strong>.
              Open it to activate your account.
            </>
          ) : (
            "Open the verification link in your email to activate your account."
          )
        }
      />
      <div className="instruction-card">
        <span>1</span>
        <p>Open the message from Postal Service.</p>
        <span>2</span>
        <p>Select the email verification link.</p>
        <span>3</span>
        <p>Return here and sign in.</p>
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
          Resend verification email
        </Button>
      </form>
      <FormFooter>
        <AppLink to="/login">Back to sign in</AppLink>
      </FormFooter>
    </div>
  );
}
