import { useId, useState, type InputHTMLAttributes } from "react";
import {
  EyeIcon,
  LocationIcon,
  LockIcon,
  MailIcon,
  PhoneIcon,
  UserIcon,
} from "./Icons";
import { useI18n } from "../i18n/I18nContext";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  icon?: "mail" | "lock" | "user" | "phone" | "location";
}

function FieldIcon({ icon }: { icon: NonNullable<FormFieldProps["icon"]> }) {
  switch (icon) {
    case "mail":
      return <MailIcon />;
    case "lock":
      return <LockIcon />;
    case "user":
      return <UserIcon />;
    case "phone":
      return <PhoneIcon />;
    case "location":
      return <LocationIcon />;
  }
}

export function FormField({
  label,
  error,
  hint,
  icon,
  type = "text",
  id: suppliedId,
  className = "",
  ...inputProps
}: FormFieldProps) {
  const { t } = useI18n();
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`field ${error ? "field-invalid" : ""} ${className}`}>
      <label className="field-label" htmlFor={id}>
        {t(label)}
      </label>
      <div className="input-wrap">
        {icon && (
          <span className="input-icon">
            <FieldIcon icon={icon} />
          </span>
        )}
        <input
          {...inputProps}
          placeholder={inputProps.placeholder ? t(inputProps.placeholder) : undefined}
          id={id}
          type={isPassword && showPassword ? "text" : type}
          className={`field-input ${icon ? "field-input-icon" : ""}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
        />
        {isPassword && (
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={t(showPassword ? "Hide password" : "Show password")}
          >
            <EyeIcon crossed={showPassword} />
          </button>
        )}
      </div>
      {hint && !error && (
        <p className="field-hint" id={`${id}-hint`}>
          {t(hint)}
        </p>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {t(error)}
        </p>
      )}
    </div>
  );
}
