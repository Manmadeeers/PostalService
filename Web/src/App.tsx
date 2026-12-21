import { useEffect } from "react";
import { useAuth } from "./auth/AuthContext";
import { AuthShell, FormHeader } from "./components/AuthShell";
import { AppLink, navigate, useLocation } from "./lib/navigation";
import { AccountPage } from "./pages/AccountPage";
import { AdminPage } from "./pages/AdminPage";
import { ConfirmEmailPage } from "./pages/ConfirmEmailPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LoginPage } from "./pages/LoginPage";
import { OperatorDashboardPage } from "./pages/OperatorDashboardPage";
import { PostalItemsPage } from "./pages/PostalItemsPage";
import { PostOfficesPage } from "./pages/PostOfficesPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { TrackingPage } from "./pages/TrackingPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { ContractorRegistrationPage } from "./pages/ContractorRegistrationPage";
import { ContractorDashboardPage } from "./pages/ContractorDashboardPage";
import { useI18n } from "./i18n/I18nContext";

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

function ProtectedPostalItems() {
  const { user, isReady } = useAuth();
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
    else if (isReady && user?.role !== "client")
      navigate("/account", { replace: true });
  }, [isReady, user]);
  if (!isReady || !user || user.role !== "client") return <LoadingScreen />;
  return <PostalItemsPage />;
}

function ProtectedPostOffices() {
  const { user, isReady } = useAuth();
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
  }, [isReady, user]);
  if (!isReady || !user) return <LoadingScreen />;
  return <PostOfficesPage />;
}

function ProtectedOperator() {
  const { user, isReady } = useAuth();
  const isOperator =
    user?.role === "operator" || user?.role === "warehouse_operator";
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
    else if (isReady && !isOperator) navigate("/account", { replace: true });
  }, [isOperator, isReady, user]);
  if (!isReady || !user || !isOperator) return <LoadingScreen />;
  return <OperatorDashboardPage />;
}

function ProtectedContractor() {
  const { user, isReady } = useAuth();
  useEffect(() => {
    if (isReady && !user) navigate("/login", { replace: true });
    else if (isReady && user?.role !== "contractor")
      navigate("/account", { replace: true });
  }, [isReady, user]);
  if (!isReady || !user || user.role !== "contractor") return <LoadingScreen />;
  return <ContractorDashboardPage />;
}

function LoadingScreen() {
  const { t } = useI18n();
  return (
    <main className="loading-screen">
      <div className="large-loader" />
      <p>{t("Loading…")}</p>
    </main>
  );
}

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="form-card centered-card">
      <FormHeader
        eyebrow="404"
        title="Page not found"
        description="The page may have moved, or the address may be incomplete."
      />
      <AppLink to="/login" className="button button-primary button-full">
        {t("Return to sign in")}
      </AppLink>
    </div>
  );
}

export function App() {
  const location = useLocation();

  if (location.pathname === "/account") return <ProtectedAccount />;
  if (location.pathname === "/admin") return <ProtectedAdmin />;
  if (location.pathname === "/postal-items") return <ProtectedPostalItems />;
  if (location.pathname === "/post-offices") return <ProtectedPostOffices />;
  if (location.pathname === "/operator") return <ProtectedOperator />;
  if (location.pathname === "/contractor") return <ProtectedContractor />;

  let page;
  switch (location.pathname) {
    case "/":
    case "/login":
      page = <LoginPage />;
      break;
    case "/register":
      page = <RegisterPage />;
      break;
    case "/contractor-register":
      page = <ContractorRegistrationPage />;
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
    case "/tracking":
      page = <TrackingPage search={location.search} />;
      break;
    default:
      page = <NotFoundPage />;
  }

  const trackingStory =
    location.pathname === "/tracking"
      ? {
          label: "Postal tracking",
          eyebrow: "Postal Service",
          title: "Postal tracking",
          description: "Check an item's current status and tracking history.",
        }
      : undefined;

  const contractorStory =
    location.pathname === "/contractor-register"
      ? {
          label: "Carrier partnership",
          eyebrow: "Postal Service",
          title: "Move mail between cities",
          description:
            "Register your transport organization, publish a recurring schedule, and receive parcel assignments.",
        }
      : undefined;

  return <AuthShell story={trackingStory ?? contractorStory}>{page}</AuthShell>;
}
