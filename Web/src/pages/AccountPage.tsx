import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PasswordChecklist } from "../components/PasswordChecklist";
import { ProfileForm } from "../components/ProfileForm";
import { PostalMark, ThemeToggle } from "../components/AuthShell";
import { CheckIcon, EditIcon, ShieldIcon, UserIcon } from "../components/Icons";
import { roleLabel } from "../admin/types";
import { getErrorMessage } from "../lib/api";
import { AppLink, navigate } from "../lib/navigation";

export function AccountPage() {
  const { user, logout, updateProfile, authRequest } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 12) {
      setError("Choose a password with at least 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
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
      setMessage(result.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <main className="account-page">
      <header className="account-header">
        <PostalMark />
        <div className="account-header-actions">
          {user?.role === "admin" && (
            <AppLink to="/admin" className="button button-primary">
              Admin workspace
            </AppLink>
          )}
          <ThemeToggle />
          <Button variant="secondary" loading={signingOut} onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <div className="account-content">
        <section className="account-hero">
          <div>
            <span className="eyebrow">Account center</span>
            <h1>
              {user?.fullName
                ? `Good to see you, ${user.fullName.split(" ")[0]}.`
                : "Good to see you."}
            </h1>
            <p>
              Manage your sign-in details and account security from one place.
            </p>
          </div>
          <div className="profile-ticket">
            <span className="profile-avatar">
              <UserIcon />
            </span>
            <span>
              <small>{user?.fullName ?? "Signed in as"}</small>
              <strong>{user?.email}</strong>
            </span>
            <div className="profile-badges">
              <span className="role-badge">
                {user ? roleLabel(user.role) : "Client"}
              </span>
              <span className="verified-badge">
                <CheckIcon /> Verified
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
                  <span className="form-eyebrow">Personal details</span>
                  <h2>Your profile</h2>
                </div>
              </header>
              <div className="profile-readonly-row">
                <div>
                  <span>Email address</span>
                  <strong>{user?.email}</strong>
                </div>
                <div>
                  <span>Account role</span>
                  <strong>
                  {user ? roleLabel(user.role) : "Client"}
                  </strong>
                </div>
              </div>
              <p className="settings-description">
                Keep your contact and delivery details current. Email and
                account role are managed separately for security.
              </p>
              {user && <ProfileForm user={user} onSave={updateProfile} />}
            </section>
            <section className="settings-card">
              <header className="settings-header">
                <span className="settings-icon">
                  <ShieldIcon />
                </span>
                <div>
                  <span className="form-eyebrow">Security</span>
                  <h2>Change password</h2>
                </div>
              </header>
              <p className="settings-description">
                Changing your password signs out every other active session.
                This device will stay signed in.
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
                      ? "Passwords do not match."
                      : undefined
                  }
                  required
                />
                <Button type="submit" loading={submitting}>
                  Update password
                </Button>
              </form>
            </section>
          </div>
          <aside className="account-aside">
            <div>
              <span className="form-eyebrow">Profile snapshot</span>
              <h3>Your details, ready for delivery.</h3>
              <dl className="profile-summary">
                <div>
                  <dt>Name</dt>
                  <dd>{user?.fullName ?? "Not provided"}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{user?.phone ?? "Not provided"}</dd>
                </div>
                <div>
                  <dt>Address</dt>
                  <dd>{user?.address ?? "Not provided"}</dd>
                </div>
              </dl>
            </div>
            <div className="security-tips">
              <span className="form-eyebrow">Security tips</span>
              <ul>
                <li>Use a unique password you don’t use elsewhere.</li>
                <li>Never share verification or reset links.</li>
                <li>Sign out on shared or public devices.</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
