import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { ApiError, getErrorMessage } from "../lib/api";
import { AppLink, navigate } from "../lib/navigation";

export function LoginPage() {
  const { login, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate("/account", { replace: true });
  }, [user]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setUnverified(false);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/account", { replace: true });
    } catch (caught) {
      setUnverified(
        caught instanceof ApiError && caught.code === "EMAIL_NOT_VERIFIED",
      );
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-card">
      <FormHeader
        eyebrow="Welcome back"
        title="Sign in to your account"
        description="Use the email address and password connected to your Postal Service account."
      />

      <form className="auth-form" onSubmit={submit} noValidate>
        {error && (
          <Feedback tone="error">
            <p>{error}</p>
            {unverified && (
              <AppLink
                to={`/verify-email?email=${encodeURIComponent(email)}`}
                className="inline-link"
              >
                Send a new verification email
              </AppLink>
            )}
          </Feedback>
        )}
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
        <div className="field-with-action">
          <FormField
            label="Password"
            icon="lock"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <AppLink to="/forgot-password" className="field-action">
            Forgot password?
          </AppLink>
        </div>
        <Button type="submit" fullWidth loading={submitting}>
          Sign in
        </Button>
      </form>

      <FormFooter>
        New to Postal Service?{" "}
        <AppLink to="/register">Create an account</AppLink>
      </FormFooter>
    </div>
  );
}
