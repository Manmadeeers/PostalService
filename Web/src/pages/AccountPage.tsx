import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { PortalHeader } from "../components/PortalHeader";
import { ProfileForm } from "../components/ProfileForm";
import { CheckIcon, EditIcon, ShieldIcon, UserIcon } from "../components/Icons";
import { roleLabel } from "../admin/types";
import { getErrorMessage } from "../lib/api";
import { useI18n } from "../i18n/I18nContext";

export function AccountPage() {
  const { t } = useI18n();
  const { user, updateProfile, authRequest } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 12) {
      setError(t("Choose a password with at least 12 characters."));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("The new passwords do not match."));
      return;
    }
    setSubmitting(true);
    try {
      const result = await authRequest<{ message: string }>(
        "/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify({ currentPassword, newPassword }),
        },
      );
      setMessage(t(result.message));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="account-page">
      <PortalHeader
        links={
          user?.role === "admin"
            ? [{ label: "Admin workspace", to: "/admin", primary: true }]
            : user?.role === "operator" || user?.role === "warehouse_operator"
              ? [
                  {
                    label: "Operator workspace",
                    to: "/operator",
                    primary: true,
                  },
                ]
              : user?.role === "contractor"
                ? [
                    {
                      label: "Contractor workspace",
                      to: "/contractor",
                      primary: true,
                    },
                  ]
                : user?.role === "client"
                  ? [
                      {
                        label: "Postal items",
                        to: "/postal-items",
                        primary: true,
                      },
                    ]
                  : []
        }
      />
      <div className="account-content">
        <section className="account-hero">
          <div>
            <span className="eyebrow">{t("Account")}</span>
            <h1>{t("Account settings")}</h1>
            <p>{t("Update your profile details and password.")}</p>
          </div>
          <div className="profile-ticket">
            <span className="profile-avatar">
              <UserIcon />
            </span>
            <span>
              <small>{user?.fullName ?? t("Signed in as")}</small>
              <strong>{user?.email}</strong>
            </span>
            <div className="profile-badges">
              <span className="role-badge">
                {t(user ? roleLabel(user.role) : "Client")}
              </span>
              <span className="verified-badge">
                <CheckIcon /> {t("Verified")}
              </span>
            </div>
          </div>
        </section>
        <div className="account-grid">
          <div className="account-settings-stack">
            <section className="settings-card profile-settings-card">
              <header className="settings-header">
                <span className="settings-icon">
                  <EditIcon />
                </span>
                <div>
                  <span className="form-eyebrow">{t("Personal details")}</span>
                  <h2>{t("Your profile")}</h2>
                </div>
              </header>
              <div className="profile-readonly-row">
                <div>
                  <span>{t("Email address")}</span>
                  <strong>{user?.email}</strong>
                </div>
                <div>
                  <span>{t("Account role")}</span>
                  <strong>{t(user ? roleLabel(user.role) : "Client")}</strong>
                </div>
              </div>
              <p className="settings-description">
                {t(
                  "Keep your contact and delivery details current. Email and account role are managed separately for security.",
                )}
              </p>
              {user && <ProfileForm user={user} onSave={updateProfile} />}
            </section>
            <section className="settings-card">
              <header className="settings-header">
                <span className="settings-icon">
                  <ShieldIcon />
                </span>
                <div>
                  <span className="form-eyebrow">{t("Security")}</span>
                  <h2>{t("Change password")}</h2>
                </div>
              </header>
              <p className="settings-description">
                {t(
                  "Changing your password signs out every other active session. This device will stay signed in.",
                )}
              </p>
              <form className="auth-form" onSubmit={changePassword}>
                {message && <Feedback tone="success">{message}</Feedback>}
                {error && <Feedback tone="error">{error}</Feedback>}
                <FormField
                  label="Current password"
                  icon="lock"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                />
                <FormField
                  label="New password"
                  icon="lock"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
                <PasswordChecklist password={newPassword} />
                <FormField
                  label="Confirm new password"
                  icon="lock"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  error={
                    confirmPassword && confirmPassword !== newPassword
                      ? t("Passwords do not match.")
                      : undefined
                  }
                  required
                />
                <Button type="submit" loading={submitting}>
                  {t("Update password")}
                </Button>
              </form>
            </section>
          </div>
          <aside className="account-aside">
            <div>
              <span className="form-eyebrow">{t("Profile details")}</span>
              <h3>{t("Saved information")}</h3>
              <dl className="profile-summary">
                <div>
                  <dt>{t("Name")}</dt>
                  <dd>{user?.fullName ?? t("Not provided")}</dd>
                </div>
                <div>
                  <dt>{t("Phone")}</dt>
                  <dd>{user?.phone ?? t("Not provided")}</dd>
                </div>
                <div>
                  <dt>{t("Address")}</dt>
                  <dd>{user?.address ?? t("Not provided")}</dd>
                </div>
              </dl>
            </div>
            <div className="security-tips">
              <span className="form-eyebrow">{t("Security tips")}</span>
              <ul>
                <li>{t("Use a unique password you don’t use elsewhere.")}</li>
                <li>{t("Never share verification or reset links.")}</li>
                <li>{t("Sign out on shared or public devices.")}</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
