import { useId, type TextareaHTMLAttributes } from "react";
import { LocationIcon } from "./Icons";

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
  icon?: "location";
}

export function TextAreaField({
  label,
  error,
  hint,
  icon,
  id: suppliedId,
  className = "",
  ...textareaProps
}: TextAreaFieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`field ${error ? "field-invalid" : ""} ${className}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-wrap">
        {icon && (
          <span className="input-icon textarea-icon">
            <LocationIcon />
          </span>
        )}
        <textarea
          {...textareaProps}
          id={id}
          className={`field-input field-textarea ${icon ? "field-input-icon" : ""}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
        />
      </div>
      {hint && !error && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
