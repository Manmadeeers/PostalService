import { useEffect, useState, type ReactNode } from "react";
import { AppLink } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";
import { MailIcon, MoonIcon, SunIcon } from "./Icons";

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  const applied = document.documentElement.dataset.theme;
  if (applied === "light" || applied === "dark") return applied;

  const saved = localStorage.getItem("postal-service.theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeToggle() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#09131f" : "#f4ebdc");
    localStorage.setItem("postal-service.theme", theme);
  }, [theme]);

  const next = theme === "light" ? "dark" : "light";
  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={() => setTheme(next)}
      aria-label={t("Switch to {mode} mode", { mode: t(next) })}
      title={t("Switch to {mode} mode", { mode: t(next) })}
    >
      <span className="theme-icon">
        {theme === "light" ? <SunIcon /> : <MoonIcon />}
      </span>
      <span>{t(theme === "light" ? "Light" : "Dark")}</span>
    </button>
  );
}

export function LanguageToggle() {
  const { language, setLanguage, t } = useI18n();
  const next = language === "en" ? "ru" : "en";
  const nextLabel = next === "en" ? t("English") : t("Russian");

  return (
    <button
      className="theme-toggle language-toggle"
      type="button"
      onClick={() => setLanguage(next)}
      aria-label={t("Switch language to {language}", { language: nextLabel })}
      title={t("Switch language to {language}", { language: nextLabel })}
    >
      <span className="language-code" aria-hidden="true">
        {language.toUpperCase()}
      </span>
      <span>{language === "en" ? t("English") : t("Russian")}</span>
    </button>
  );
}

export function PostalMark({ to = "/login" }: { to?: string }) {
  const { t } = useI18n();
  return (
    <AppLink
      to={to}
      className="postal-mark"
      aria-label={t("Postal Service home")}
    >
      <MailIcon className="postal-mark-icon" />
      <strong>{t("Postal Service")}</strong>
    </AppLink>
  );
}

export function AuthShell({
  children,
  story = {
    label: "Account access",
    eyebrow: "Postal Service",
    title: "Account access",
    description:
      "Sign in, create an account, verify your email, or reset your password.",
  },
}: {
  children: ReactNode;
  story?: {
    label: string;
    eyebrow: string;
    title: string;
    description: string;
  };
}) {
  const { t } = useI18n();
  return (
    <main className="auth-shell">
      <header className="site-header">
        <PostalMark />
        <div className="site-header-actions">
          <AppLink to="/tracking" className="button button-quiet auth-track-link">
            {t("Track item")}
          </AppLink>
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>
      <div className="auth-stage">
        <aside className="auth-story" aria-label={t(story.label)}>
          <div className="story-copy">
            <span className="eyebrow">{t(story.eyebrow)}</span>
            <h1>{t(story.title)}</h1>
            <p>{t(story.description)}</p>
          </div>
        </aside>
        <section className="auth-panel">{children}</section>
      </div>
      <footer className="site-footer">
        <span>© {new Date().getFullYear()} {t("Postal Service")}</span>
      </footer>
    </main>
  );
}

export function FormHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <header className="form-header">
      <span className="form-eyebrow">{t(eyebrow)}</span>
      <h2>{t(title)}</h2>
      <p>{typeof description === "string" ? t(description) : description}</p>
    </header>
  );
}

export function FormFooter({ children }: { children: ReactNode }) {
  return <div className="form-footer">{children}</div>;
}
