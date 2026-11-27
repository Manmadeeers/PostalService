import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { AppLink, navigate } from "../lib/navigation";
import { PostalMark, ThemeToggle } from "./AuthShell";
import { Button } from "./Button";

export interface PortalHeaderLink {
  label: string;
  to: string;
  primary?: boolean;
}

export function PortalHeader({
  links = [],
  className = "",
}: {
  links?: PortalHeaderLink[];
  className?: string;
}) {
  const { logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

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
        {links.map((link) => (
          <AppLink
            key={link.to}
            to={link.to}
            className={`button button-${link.primary ? "primary" : "secondary"}`}
          >
            {link.label}
          </AppLink>
        ))}
        <ThemeToggle />
        <Button variant="secondary" loading={signingOut} onClick={signOut}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
