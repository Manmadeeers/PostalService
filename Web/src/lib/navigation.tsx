import { useEffect, useState, type MouseEvent, type ReactNode } from "react";

export interface AppLocation {
  pathname: string;
  search: string;
}

function currentLocation(): AppLocation {
  return { pathname: window.location.pathname, search: window.location.search };
}

export function navigate(to: string, options?: { replace?: boolean }) {
  if (options?.replace) {
    window.history.replaceState({}, "", to);
  } else {
    window.history.pushState({}, "", to);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function useLocation(): AppLocation {
  const [location, setLocation] = useState(currentLocation);

  useEffect(() => {
    const onChange = () => setLocation(currentLocation());
    window.addEventListener("popstate", onChange);
    return () => window.removeEventListener("popstate", onChange);
  }, []);

  return location;
}

export function AppLink({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
