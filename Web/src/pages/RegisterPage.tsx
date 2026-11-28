import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { FormFooter, FormHeader } from "../components/AuthShell";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { TextAreaField } from "../components/TextAreaField";
import { apiRequest, getErrorMessage, type User } from "../lib/api";
import { AppLink, navigate } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";

interface RegistrationResult {
  user: User;
  message: string;
}

export function RegisterPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
    setSubmitting(true);
    try {
      await apiRequest<RegistrationResult>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          ...(fullName.trim() ? { fullName } : {}),
          ...(phone.trim() ? { phone } : {}),
          ...(address.trim() ? { address } : {}),
        }),
      });
      navigate(
        `/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`,
      );
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-card form-card-wide">
      <FormHeader
        eyebrow="Account setup"
        title="Create account"
        description="Enter your details. You must verify your email before signing in."
      />
      <form className="auth-form" onSubmit={submit} noValidate>
        {error && <Feedback tone="error">{error}</Feedback>}
        <FormField
          label="Full name"
          icon="user"
          autoComplete="name"
          maxLength={200}
          placeholder="Your full name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          hint="Optional — you can add or change this later."
        />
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
        <FormField
          label="Password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Create a password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <PasswordChecklist password={password} />
        <FormField
          label="Confirm password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={
            confirmPassword && password !== confirmPassword
              ? t("Passwords do not match.")
              : undefined
          }
          required
        />
        <div className="optional-profile-fields">
          <FormField
            label="Phone number"
            icon="phone"
            type="tel"
            autoComplete="tel"
            maxLength={32}
            placeholder="+375 29 000 00 00"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <TextAreaField
            label="Delivery address"
            icon="location"
            autoComplete="street-address"
            maxLength={500}
            rows={2}
            placeholder="Street, building, apartment, city and postal code"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            hint="Phone and address are optional and editable from your profile."
          />
        </div>
        <Button type="submit" fullWidth loading={submitting}>
          {t("Create account")}
        </Button>
      </form>
      <FormFooter>
        {t("Already have an account?")}{" "}
        <AppLink to="/login">{t("Sign in")}</AppLink>
        <span className="form-footer-divider"> · </span>
        <AppLink to="/contractor-register">
          {t("Register an organization")}
        </AppLink>
      </FormFooter>
    </div>
  );
}
