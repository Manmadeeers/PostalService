import { useEffect, useState, type ReactNode } from "react";
import { AppLink } from "../lib/navigation";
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
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span className="theme-icon">
        {theme === "light" ? <SunIcon /> : <MoonIcon />}
      </span>
      <span>{theme === "light" ? "Light" : "Dark"}</span>
    </button>
  );
}

export function PostalMark({ to = "/login" }: { to?: string }) {
  return (
    <AppLink
      to={to}
      className="postal-mark"
      aria-label="Postal Service home"
    >
      <MailIcon className="postal-mark-icon" />
      <strong>Postal Service</strong>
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
  return (
    <main className="auth-shell">
      <header className="site-header">
        <PostalMark />
        <div className="site-header-actions">
          <AppLink to="/tracking" className="button button-quiet auth-track-link">
            Track item
          </AppLink>
          <ThemeToggle />
        </div>
      </header>
      <div className="auth-stage">
        <aside className="auth-story" aria-label={story.label}>
          <div className="story-copy">
            <span className="eyebrow">{story.eyebrow}</span>
            <h1>{story.title}</h1>
            <p>{story.description}</p>
          </div>
        </aside>
        <section className="auth-panel">{children}</section>
      </div>
      <footer className="site-footer">
        <span>© {new Date().getFullYear()} Postal Service</span>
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
  return (
    <header className="form-header">
      <span className="form-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </header>
  );
}

export function FormFooter({ children }: { children: ReactNode }) {
  return <div className="form-footer">{children}</div>;
}
