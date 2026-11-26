import { CheckIcon } from "./Icons";

export function PasswordChecklist({ password }: { password: string }) {
  const rules = [
    { label: "At least 12 characters", met: password.length >= 12 },
    { label: "A letter", met: /[a-z]/i.test(password) },
    { label: "A number or symbol", met: /[^a-z]/i.test(password) },
  ];

  return (
    <div className="password-rules" aria-label="Password requirements">
      {rules.map((rule) => (
        <span
          className={rule.met ? "password-rule met" : "password-rule"}
          key={rule.label}
        >
          <CheckIcon />
          {rule.label}
        </span>
      ))}
    </div>
  );
}
