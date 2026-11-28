import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ProfileUpdate, User } from "../lib/api";
import { getErrorMessage } from "../lib/api";
import { Button } from "./Button";
import { Feedback } from "./Feedback";
import { FormField } from "./FormField";
import { TextAreaField } from "./TextAreaField";
import { useI18n } from "../i18n/I18nContext";

interface ProfileValues {
  fullName: string;
  phone: string;
  address: string;
}

interface ProfileFormProps {
  user: User;
  onSave(profile: ProfileUpdate): Promise<User>;
}

function valuesFromUser(user: User): ProfileValues {
  return {
    fullName: user.fullName ?? "",
    phone: user.phone ?? "",
    address: user.address ?? "",
  };
}

function nullable(value: string) {
  const trimmed = value.trim();
  return trimmed || null;
}

export function ProfileForm({ user, onSave }: ProfileFormProps) {
  const { t } = useI18n();
  const initialValues = useMemo(() => valuesFromUser(user), [user]);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => setValues(initialValues), [initialValues]);

  const dirty =
    values.fullName !== initialValues.fullName ||
    values.phone !== initialValues.phone ||
    values.address !== initialValues.address;

  const setField = (field: keyof ProfileValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setMessage("");
  };

  const reset = () => {
    setValues(initialValues);
    setError("");
    setMessage("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");

    const phone = nullable(values.phone);
    if (phone && phone.length < 3) {
      setError(
        t("Enter a phone number with at least 3 characters or leave it blank."),
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        fullName: nullable(values.fullName),
        phone,
        address: nullable(values.address),
      });
      setMessage(t("Your profile details have been updated."));
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="auth-form profile-form" onSubmit={submit}>
      {message && <Feedback tone="success">{message}</Feedback>}
      {error && <Feedback tone="error">{error}</Feedback>}
      <div className="profile-form-grid">
        <FormField
          label="Full name"
          icon="user"
          autoComplete="name"
          maxLength={200}
          placeholder="Your full name"
          value={values.fullName}
          onChange={(event) => setField("fullName", event.target.value)}
        />
        <FormField
          label="Phone number"
          icon="phone"
          type="tel"
          autoComplete="tel"
          maxLength={32}
          placeholder="+375 29 000 00 00"
          value={values.phone}
          onChange={(event) => setField("phone", event.target.value)}
        />
      </div>
      <TextAreaField
        label="Delivery address"
        icon="location"
        autoComplete="street-address"
        maxLength={500}
        rows={3}
        placeholder="Street, building, apartment, city and postal code"
        value={values.address}
        onChange={(event) => setField("address", event.target.value)}
        hint="Leave any optional field blank to remove it from your profile."
      />
      <div className="profile-form-actions">
        <Button type="submit" loading={submitting} disabled={!dirty}>
          {t("Save profile")}
        </Button>
        {dirty && (
          <Button type="button" variant="quiet" onClick={reset}>
            {t("Discard changes")}
          </Button>
        )}
      </div>
    </form>
  );
}
