import { useId, type SelectHTMLAttributes } from "react";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
}

export function SelectField({
  label,
  hint,
  id: suppliedId,
  className = "",
  children,
  ...props
}: SelectFieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;

  return (
    <div className={`field ${className}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="select-wrap">
        <select
          {...props}
          id={id}
          className="field-input field-select"
          aria-describedby={hint ? `${id}-hint` : undefined}
        >
          {children}
        </select>
      </div>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
