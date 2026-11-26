import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { SelectField } from "../components/SelectField";
import { getErrorMessage, type UserRole } from "../lib/api";
import type { AdminUser, PostOffice } from "./types";
import { roleLabel, USER_ROLES } from "./types";

interface UserEdit {
  email: string;
  role: UserRole;
  officeId: string;
  password: string;
}

interface AdminUsersPanelProps {
  currentUserId: string;
  request<T>(path: string, init?: RequestInit): Promise<T>;
}

export function AdminUsersPanel({
  currentUserId,
  request,
}: AdminUsersPanelProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [offices, setOffices] = useState<PostOffice[]>([]);
  const [edits, setEdits] = useState<Record<string, UserEdit>>({});
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(
    async (filters = { role, email, name }) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (filters.role) params.set("role", filters.role);
        if (filters.email.trim()) params.set("email", filters.email.trim());
        if (filters.name.trim()) params.set("name", filters.name.trim());
        const query = params.size ? `?${params.toString()}` : "";
        const [userResult, officeResult] = await Promise.all([
          request<{ users: AdminUser[] }>(`/admin/users${query}`),
          request<{ offices: PostOffice[] }>("/admin/offices"),
        ]);
        setUsers(userResult.users);
        setOffices(officeResult.offices);
        setEdits({});
      } catch (caught) {
        setError(getErrorMessage(caught));
      } finally {
        setLoading(false);
      }
    },
    [email, name, request, role],
  );

  useEffect(() => {
    void load();
  }, []);

  const editFor = (user: AdminUser): UserEdit =>
    edits[user.id] ?? {
      email: user.email,
      role: user.role,
      officeId: user.officeId ?? "",
      password: "",
    };

  const setEdit = (user: AdminUser, field: keyof UserEdit, value: string) => {
    setEdits((current) => ({
      ...current,
      [user.id]: { ...editFor(user), [field]: value },
    }));
    setMessage("");
  };

  const mutate = async (
    key: string,
    action: () => Promise<unknown>,
    success: string,
  ) => {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy("");
    }
  };

  const filter = (event: FormEvent) => {
    event.preventDefault();
    void load();
  };

  const clearFilters = () => {
    setRole("");
    setEmail("");
    setName("");
    void load({ role: "", email: "", name: "" });
  };

  const deleteUser = (user: AdminUser) => {
    if (
      !window.confirm(
        `Delete ${user.fullName ?? user.email}? This removes their account and active sessions.`,
      )
    ) {
      return;
    }
    void mutate(
      `${user.id}:delete`,
      () => request(`/admin/users/${user.id}`, { method: "DELETE" }),
      `${user.fullName ?? user.email} was deleted.`,
    );
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-users-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">Account administration</span>
          <h2 id="admin-users-title">Users</h2>
          <p>Search accounts, manage access, reset credentials, and assign operators.</p>
        </div>
        <Button variant="secondary" onClick={() => void load()} loading={loading}>
          Refresh
        </Button>
      </div>

      <form className="admin-filters" onSubmit={filter}>
        <SelectField label="Role" value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="">All roles</option>
          {USER_ROLES.map((option) => (
            <option key={option} value={option}>{roleLabel(option)}</option>
          ))}
        </SelectField>
        <FormField label="Email contains" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" />
        <FormField label="Name contains" value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" />
        <div className="admin-filter-actions">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="quiet" onClick={clearFilters}>Clear</Button>
        </div>
      </form>

      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}
      {!loading && users.length === 0 && <div className="admin-empty">No users match these filters.</div>}

      <div className="admin-card-grid">
        {users.map((user) => {
          const edit = editFor(user);
          const isSelf = user.id === currentUserId;
          return (
            <article className="admin-card user-admin-card" key={user.id}>
              <header className="admin-card-header">
                <div>
                  <span className={`admin-role admin-role-${user.role}`}>{roleLabel(user.role)}</span>
                  <h3>{user.fullName ?? "Unnamed user"}</h3>
                  <p>{user.email}</p>
                </div>
                {isSelf && <span className="current-user-chip">You</span>}
              </header>
              <div className="admin-card-meta">
                <span>{user.emailVerified ? "Verified email" : "Email pending"}</span>
                <span>Joined {new Date(user.createdAt).toLocaleDateString()}</span>
                {user.officePostIndex && <span>Office {user.officePostIndex}</span>}
              </div>

              <div className="admin-card-section">
                <FormField label="Email address" type="email" value={edit.email} onChange={(event) => setEdit(user, "email", event.target.value)} />
                <Button
                  variant="secondary"
                  loading={busy === `${user.id}:email`}
                  disabled={edit.email.trim().toLowerCase() === user.email}
                  onClick={() => void mutate(
                    `${user.id}:email`,
                    () => request(`/admin/users/${user.id}/email`, { method: "PATCH", body: JSON.stringify({ email: edit.email }) }),
                    `Email updated for ${user.fullName ?? user.email}.`,
                  )}
                >Save email</Button>
              </div>

              <div className="admin-card-section">
                <SelectField label="Role" value={edit.role} disabled={isSelf} onChange={(event) => setEdit(user, "role", event.target.value)}>
                  {USER_ROLES.map((option) => <option key={option} value={option}>{roleLabel(option)}</option>)}
                </SelectField>
                <Button
                  variant="secondary"
                  loading={busy === `${user.id}:role`}
                  disabled={isSelf || edit.role === user.role}
                  onClick={() => void mutate(
                    `${user.id}:role`,
                    () => request(`/admin/users/${user.id}/role`, { method: "PATCH", body: JSON.stringify({ role: edit.role }) }),
                    `Role updated for ${user.fullName ?? user.email}.`,
                  )}
                >Save role</Button>
              </div>

              {edit.role === "operator" && (
                <div className="admin-card-section">
                  <SelectField label="Assigned post office" value={edit.officeId} onChange={(event) => setEdit(user, "officeId", event.target.value)}>
                    <option value="">Not assigned</option>
                    {offices.map((office) => <option key={office.id} value={office.id}>{office.postIndex} — {office.address}</option>)}
                  </SelectField>
                  <Button
                    variant="secondary"
                    loading={busy === `${user.id}:office`}
                    disabled={edit.officeId === (user.officeId ?? "")}
                    onClick={() => void mutate(
                      `${user.id}:office`,
                      () => request(`/admin/users/${user.id}/office`, { method: "PATCH", body: JSON.stringify({ officeId: edit.officeId || null }) }),
                      `Office assignment updated for ${user.fullName ?? user.email}.`,
                    )}
                  >Save office</Button>
                </div>
              )}

              <div className="admin-card-section">
                <FormField label="Temporary password" type="password" autoComplete="new-password" value={edit.password} onChange={(event) => setEdit(user, "password", event.target.value)} placeholder="At least 12 characters" disabled={isSelf} />
                <Button
                  variant="secondary"
                  loading={busy === `${user.id}:password`}
                  disabled={isSelf || edit.password.length < 12}
                  onClick={() => void mutate(
                    `${user.id}:password`,
                    () => request(`/admin/users/${user.id}/password`, { method: "PATCH", body: JSON.stringify({ password: edit.password }) }),
                    `Password reset for ${user.fullName ?? user.email}; their sessions were revoked.`,
                  )}
                >Reset password</Button>
              </div>

              <Button variant="danger" fullWidth disabled={isSelf} loading={busy === `${user.id}:delete`} onClick={() => deleteUser(user)}>
                Delete user
              </Button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
