import { useEffect, useState, type ReactNode } from "react";
import { AppLink } from "../lib/navigation";
import { MoonIcon, ShieldIcon, SunIcon } from "./Icons";

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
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

export function PostalMark() {
  return (
    <AppLink
      to="/login"
      className="postal-mark"
      aria-label="Postal Service home"
    >
      <span className="postal-mark-icon" aria-hidden="true">
        <span className="postal-fold" />
      </span>
      <span>
        <strong>Postal Service</strong>
        <small>Delivered with care</small>
      </span>
    </AppLink>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <header className="site-header">
        <PostalMark />
        <ThemeToggle />
      </header>
      <div className="auth-stage">
        <aside className="auth-story" aria-label="Postal Service welcome">
          <div className="story-copy">
            <span className="eyebrow">Your deliveries, one secure place</span>
            <h1>
              From our hands
              <br />
              to yours.
            </h1>
            <p>
              Track parcels, manage deliveries and keep every important update
              close at hand.
            </p>
          </div>
          <div className="route-line" aria-hidden="true">
            <span className="route-pin route-pin-start" />
            <span className="route-dashes" />
            <span className="route-truck">▰</span>
            <span className="route-dashes" />
            <span className="route-pin route-pin-end" />
          </div>
          <div className="security-note">
            <ShieldIcon />
            <span>
              <strong>Protected access</strong>Secure sign-in and private
              account recovery.
            </span>
          </div>
        </aside>
        <section className="auth-panel">{children}</section>
      </div>
      <footer className="site-footer">
        <span>© {new Date().getFullYear()} Postal Service</span>
        <span>Reliable by route. Personal by nature.</span>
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
