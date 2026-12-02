import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { SelectField } from "../components/SelectField";
import { TextAreaField } from "../components/TextAreaField";
import { getErrorMessage, type UserRole } from "../lib/api";
import type { AdminUser, PostOffice } from "./types";
import { useI18n } from "../i18n/I18nContext";

interface OperatorValues {
  email: string;
  fullName: string;
  address: string;
  phone: string;
  officeId: string;
  role: Extract<UserRole, "operator" | "warehouse_operator">;
}

interface OperatorDraft extends OperatorValues {
  password: string;
}

const EMPTY_OPERATOR: OperatorDraft = {
  email: "",
  fullName: "",
  address: "",
  phone: "",
  officeId: "",
  password: "",
  role: "operator",
};

export function AdminOperatorsPanel({
  request,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}) {
  const { language, t } = useI18n();
  const [operators, setOperators] = useState<AdminUser[]>([]);
  const [offices, setOffices] = useState<PostOffice[]>([]);
  const [edits, setEdits] = useState<Record<string, OperatorValues>>({});
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<OperatorDraft>(EMPTY_OPERATOR);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(
    async (filters = { email, name }) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (filters.email.trim()) params.set("email", filters.email.trim());
        if (filters.name.trim()) params.set("name", filters.name.trim());
        const query = params.size ? `?${params.toString()}` : "";
        const [operatorResult, officeResult] = await Promise.all([
          request<{ operators: AdminUser[] }>(`/admin/operators${query}`),
          request<{ offices: PostOffice[] }>("/admin/offices"),
        ]);
        setOperators(operatorResult.operators);
        setOffices(officeResult.offices);
        setEdits({});
        setPasswords({});
      } catch (caught) {
        setError(t(getErrorMessage(caught)));
      } finally {
        setLoading(false);
      }
    },
    [email, name, request],
  );

  useEffect(() => {
    void load();
  }, []);

  const valuesFor = (operator: AdminUser): OperatorValues =>
    edits[operator.id] ?? {
      email: operator.email,
      fullName: operator.fullName ?? "",
      address: operator.address ?? "",
      phone: operator.phone ?? "",
      officeId: operator.officeId ?? "",
      role:
        operator.role === "warehouse_operator"
          ? "warehouse_operator"
          : "operator",
    };

  const setOperatorField = (
    operator: AdminUser,
    field: keyof OperatorValues,
    value: string,
  ) => {
    setEdits((current) => ({
      ...current,
      [operator.id]: { ...valuesFor(operator), [field]: value },
    }));
    setMessage("");
  };

  const createOperator = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("create");
    setError("");
    setMessage("");
    try {
      await request("/admin/operators", {
        method: "POST",
        body: JSON.stringify({
          email: draft.email,
          password: draft.password,
          fullName: draft.fullName,
          address: draft.address.trim() || null,
          phone: draft.phone.trim() || null,
          officeId: draft.officeId || null,
          role: draft.role,
        }),
      });
      setDraft(EMPTY_OPERATOR);
      setMessage(t("Operator account created and ready to sign in."));
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const saveOperator = async (operator: AdminUser) => {
    const values = valuesFor(operator);
    setBusy(`${operator.id}:save`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/operators/${operator.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          email: values.email,
          fullName: values.fullName,
          address: values.address.trim() || null,
          phone: values.phone.trim() || null,
          officeId: values.officeId || null,
          role: values.role,
        }),
      });
      setMessage(t("{name} was updated.", { name: values.fullName }));
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const resetPassword = async (operator: AdminUser) => {
    const password = passwords[operator.id] ?? "";
    setBusy(`${operator.id}:password`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/users/${operator.id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password }),
      });
      setPasswords((current) => ({ ...current, [operator.id]: "" }));
      setMessage(
        t("Password reset for {name}; active sessions were revoked.", {
          name: operator.fullName ?? operator.email,
        }),
      );
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const deleteOperator = async (operator: AdminUser) => {
    if (
      !window.confirm(
        t("Delete operator {name}? This cannot be undone.", {
          name: operator.fullName ?? operator.email,
        }),
      )
    ) {
      return;
    }
    setBusy(`${operator.id}:delete`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/operators/${operator.id}`, { method: "DELETE" });
      setMessage(
        t("{name} was deleted.", { name: operator.fullName ?? operator.email }),
      );
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const clearFilters = () => {
    setEmail("");
    setName("");
    void load({ email: "", name: "" });
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-operators-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">{t("Operator management")}</span>
          <h2 id="admin-operators-title">{t("Operators")}</h2>
          <p>
            {t(
              "Create regular and warehouse operator accounts and control their assignments.",
            )}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void load()}
          loading={loading}
        >
          {t("Refresh")}
        </Button>
      </div>

      <form
        className="admin-filters operator-filters"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <FormField
          label="Email contains"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="operator@example.com"
        />
        <FormField
          label="Name contains"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Full name"
        />
        <div className="admin-filter-actions">
          <Button type="submit">{t("Apply filters")}</Button>
          <Button type="button" variant="quiet" onClick={clearFilters}>
            {t("Clear")}
          </Button>
        </div>
      </form>

      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}

      <form className="admin-create-card" onSubmit={createOperator}>
        <div className="admin-create-heading">
          <span className="form-eyebrow">{t("New employee account")}</span>
          <h3>{t("Add an operator")}</h3>
          <p className="admin-create-note">
            {t(
              "Admin-created operator emails are trusted immediately. Share the temporary password securely.",
            )}
          </p>
        </div>
        <div className="operator-create-fields">
          <FormField
            label="Full name"
            value={draft.fullName}
            maxLength={200}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                fullName: event.target.value,
              }))
            }
            required
          />
          <SelectField
            label="Operator type"
            value={draft.role}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                role: event.target.value as OperatorDraft["role"],
                officeId:
                  event.target.value === "warehouse_operator" &&
                  !offices.find(
                    (office) =>
                      office.id === current.officeId && office.isWarehouse,
                  )
                    ? ""
                    : current.officeId,
              }))
            }
          >
            <option value="operator">{t("Regular operator")}</option>
            <option value="warehouse_operator">
              {t("Warehouse operator")}
            </option>
          </SelectField>
          <FormField
            label="Email address"
            type="email"
            value={draft.email}
            maxLength={320}
            onChange={(event) =>
              setDraft((current) => ({ ...current, email: event.target.value }))
            }
            required
          />
          <FormField
            label="Temporary password"
            type="password"
            autoComplete="new-password"
            value={draft.password}
            minLength={12}
            maxLength={128}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                password: event.target.value,
              }))
            }
            hint="12–128 characters"
            required
          />
          <FormField
            label="Phone number"
            type="tel"
            value={draft.phone}
            maxLength={32}
            onChange={(event) =>
              setDraft((current) => ({ ...current, phone: event.target.value }))
            }
            placeholder="Optional"
          />
          <SelectField
            label="Assigned post office"
            value={draft.officeId}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                officeId: event.target.value,
              }))
            }
          >
            <option value="">{t("Not assigned")}</option>
            {offices
              .filter(
                (office) => draft.role === "operator" || office.isWarehouse,
              )
              .map((office) => (
                <option key={office.id} value={office.id}>
                  {office.postIndex} — {office.address}
                </option>
              ))}
          </SelectField>
          <TextAreaField
            label="Address"
            value={draft.address}
            maxLength={500}
            rows={2}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                address: event.target.value,
              }))
            }
            placeholder="Optional"
          />
        </div>
        <Button type="submit" loading={busy === "create"}>
          {t("Create operator")}
        </Button>
      </form>

      {!loading && operators.length === 0 && (
        <div className="admin-empty">
          {t("No operators match these filters.")}
        </div>
      )}
      <div className="admin-card-grid">
        {operators.map((operator) => {
          const values = valuesFor(operator);
          const password = passwords[operator.id] ?? "";
          const dirty =
            values.email.trim().toLowerCase() !== operator.email ||
            values.fullName !== (operator.fullName ?? "") ||
            values.address !== (operator.address ?? "") ||
            values.phone !== (operator.phone ?? "") ||
            values.officeId !== (operator.officeId ?? "") ||
            values.role !== operator.role;

          return (
            <article
              className="admin-card operator-admin-card"
              key={operator.id}
            >
              <header className="admin-card-header">
                <div>
                  <span className={`admin-role admin-role-${operator.role}`}>
                    {t(
                      operator.role === "warehouse_operator"
                        ? "Warehouse operator"
                        : "Regular operator",
                    )}
                  </span>
                  <h3>{operator.fullName ?? t("Unnamed operator")}</h3>
                  <p>{operator.email}</p>
                </div>
              </header>
              <div className="admin-card-meta">
                <span>
                  {t(
                    operator.emailVerified ? "Verified email" : "Email pending",
                  )}
                </span>
                <span>
                  {operator.officePostIndex
                    ? t("Office {postIndex}", {
                        postIndex: operator.officePostIndex,
                      })
                    : t("No office assigned")}
                </span>
                <span>
                  {t("Joined {date}", {
                    date: new Date(operator.createdAt).toLocaleDateString(
                      language === "ru" ? "ru-RU" : "en-GB",
                    ),
                  })}
                </span>
              </div>

              <div className="operator-card-fields">
                <FormField
                  label="Full name"
                  value={values.fullName}
                  maxLength={200}
                  onChange={(event) =>
                    setOperatorField(operator, "fullName", event.target.value)
                  }
                  required
                />
                <FormField
                  label="Email address"
                  type="email"
                  value={values.email}
                  maxLength={320}
                  onChange={(event) =>
                    setOperatorField(operator, "email", event.target.value)
                  }
                  required
                />
                <FormField
                  label="Phone number"
                  type="tel"
                  value={values.phone}
                  maxLength={32}
                  onChange={(event) =>
                    setOperatorField(operator, "phone", event.target.value)
                  }
                  placeholder="Not provided"
                />
                <SelectField
                  label="Operator type"
                  value={values.role}
                  onChange={(event) => {
                    const role = event.target.value as OperatorValues["role"];
                    const keepsOffice =
                      role === "operator" ||
                      offices.some(
                        (office) =>
                          office.id === values.officeId && office.isWarehouse,
                      );
                    setEdits((current) => ({
                      ...current,
                      [operator.id]: {
                        ...values,
                        role,
                        officeId: keepsOffice ? values.officeId : "",
                      },
                    }));
                    setMessage("");
                  }}
                >
                  <option value="operator">{t("Regular operator")}</option>
                  <option value="warehouse_operator">
                    {t("Warehouse operator")}
                  </option>
                </SelectField>
                <SelectField
                  label="Assigned post office"
                  value={values.officeId}
                  onChange={(event) =>
                    setOperatorField(operator, "officeId", event.target.value)
                  }
                >
                  <option value="">{t("Not assigned")}</option>
                  {offices
                    .filter(
                      (office) =>
                        values.role === "operator" || office.isWarehouse,
                    )
                    .map((office) => (
                      <option key={office.id} value={office.id}>
                        {office.postIndex} — {office.address}
                      </option>
                    ))}
                </SelectField>
                <TextAreaField
                  className="operator-address-field"
                  label="Address"
                  value={values.address}
                  maxLength={500}
                  rows={2}
                  onChange={(event) =>
                    setOperatorField(operator, "address", event.target.value)
                  }
                  placeholder="Not provided"
                />
              </div>
              <Button
                loading={busy === `${operator.id}:save`}
                disabled={!dirty || !values.fullName.trim()}
                onClick={() => void saveOperator(operator)}
              >
                {t("Save operator")}
              </Button>

              <div className="admin-card-section">
                <FormField
                  label="New temporary password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  minLength={12}
                  maxLength={128}
                  onChange={(event) =>
                    setPasswords((current) => ({
                      ...current,
                      [operator.id]: event.target.value,
                    }))
                  }
                  placeholder="At least 12 characters"
                />
                <Button
                  variant="secondary"
                  loading={busy === `${operator.id}:password`}
                  disabled={password.length < 12}
                  onClick={() => void resetPassword(operator)}
                >
                  {t("Reset password")}
                </Button>
              </div>

              <Button
                variant="danger"
                fullWidth
                loading={busy === `${operator.id}:delete`}
                onClick={() => void deleteOperator(operator)}
              >
                {t("Delete operator")}
              </Button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
