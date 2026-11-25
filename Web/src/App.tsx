import { useEffect } from "react";
import { useAuth } from "./auth/AuthContext";
import { AuthShell, FormHeader } from "./components/AuthShell";
import { AppLink, navigate, useLocation } from "./lib/navigation";
import { AccountPage } from "./pages/AccountPage";
import { AdminPage } from "./pages/AdminPage";
import { ConfirmEmailPage } from "./pages/ConfirmEmailPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";

function ProtectedAccount() {
  const { user, isReady } = useAuth();
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
  }, [isReady, user]);
  if (!isReady || !user) return <LoadingScreen />;
  return <AccountPage />;
}

function ProtectedAdmin() {
  const { user, isReady } = useAuth();
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
    else if (isReady && user?.role !== "admin")
      navigate("/account", { replace: true });
  }, [isReady, user]);
  if (!isReady || !user || user.role !== "admin") return <LoadingScreen />;
  return <AdminPage />;
}

function LoadingScreen() {
  return (
    <main className="loading-screen">
      <div className="large-loader" />
      <p>Preparing your route…</p>
    </main>
  );
}

function NotFoundPage() {
  return (
    <div className="form-card centered-card">
      <span className="form-eyebrow">Route not found</span>
      <FormHeader
        eyebrow="404"
        title="This address is off our route"
        description="The page may have moved, or the address may be incomplete."
      />
      <AppLink to="/login" className="button button-primary button-full">
        Return to sign in
      </AppLink>
    </div>
  );
}

export function App() {
  const location = useLocation();

  if (location.pathname === "/account") return <ProtectedAccount />;
  if (location.pathname === "/admin") return <ProtectedAdmin />;

  let page;
  switch (location.pathname) {
    case "/":
    case "/login":
      page = <LoginPage />;
      break;
    case "/register":
      page = <RegisterPage />;
      break;
    case "/verify-email":
      page = <VerifyEmailPage search={location.search} />;
      break;
    case "/confirm-email":
      page = <ConfirmEmailPage search={location.search} />;
      break;
    case "/forgot-password":
      page = <ForgotPasswordPage />;
      break;
    case "/reset-password":
      page = <ResetPasswordPage search={location.search} />;
      break;
    default:
      page = <NotFoundPage />;
  }

  return <AuthShell>{page}</AuthShell>;
}
