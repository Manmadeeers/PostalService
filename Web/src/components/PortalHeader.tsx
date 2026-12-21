import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { AppLink, navigate } from "../lib/navigation";
import { useI18n } from "../i18n/I18nContext";
import { LanguageToggle, PostalMark, ThemeToggle } from "./AuthShell";
import { Button } from "./Button";
import { NotificationCenter } from "./NotificationCenter";

export interface PortalHeaderLink {
  label: string;
  to: string;
  primary?: boolean;
}

export function PortalHeader({
  links = [],
  className = "",
  showPostOfficesLink = true,
}: {
  links?: PortalHeaderLink[];
  className?: string;
  showPostOfficesLink?: boolean;
}) {
  const { logout } = useAuth();
  const { t } = useI18n();
  const [signingOut, setSigningOut] = useState(false);
  const headerLinks: PortalHeaderLink[] = showPostOfficesLink
    ? [...links, { label: "Post offices", to: "/post-offices" }]
    : links;

  const signOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className={`account-header ${className}`}>
      <PostalMark to="/account" />
      <div className="account-header-actions">
        {headerLinks.map((link) => (
          <AppLink
            key={link.to}
            to={link.to}
            className={`button button-${link.primary ? "primary" : "secondary"}`}
          >
            {t(link.label)}
          </AppLink>
        ))}
        <NotificationCenter />
        <LanguageToggle />
        <ThemeToggle />
        <Button variant="secondary" loading={signingOut} onClick={signOut}>
          {t("Sign out")}
        </Button>
      </div>
    </header>
  );
}
