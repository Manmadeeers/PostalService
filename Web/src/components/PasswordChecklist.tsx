import { CheckIcon } from "./Icons";
import { useI18n } from "../i18n/I18nContext";

export function PasswordChecklist({ password }: { password: string }) {
  const { t } = useI18n();
  const rules = [
    { label: "At least 12 characters", met: password.length >= 12 },
    { label: "A letter", met: /[a-z]/i.test(password) },
    { label: "A number or symbol", met: /[^a-z]/i.test(password) },
  ];

  return (
    <div className="password-rules" aria-label={t("Password requirements")}>
      {rules.map((rule) => (
        <span
          className={rule.met ? "password-rule met" : "password-rule"}
          key={rule.label}
        >
          <CheckIcon />
          {t(rule.label)}
        </span>
      ))}
    </div>
  );
}
