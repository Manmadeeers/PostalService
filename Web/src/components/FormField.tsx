import { useId, useState, type InputHTMLAttributes } from 'react';
import { EyeIcon, LockIcon, MailIcon } from './Icons';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  icon?: 'mail' | 'lock';
}

export function FormField({
  label,
  error,
  hint,
  icon,
  type = 'text',
  id: suppliedId,
  className = '',
  ...inputProps
}: FormFieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`field ${error ? 'field-invalid' : ''} ${className}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-wrap">
        {icon && (
          <span className="input-icon">
            {icon === 'mail' ? <MailIcon /> : <LockIcon />}
          </span>
        )}
        <input
          {...inputProps}
          id={id}
          type={isPassword && showPassword ? 'text' : type}
          className={`field-input ${icon ? 'field-input-icon' : ''}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
        />
        {isPassword && (
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            <EyeIcon crossed={showPassword} />
          </button>
        )}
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
