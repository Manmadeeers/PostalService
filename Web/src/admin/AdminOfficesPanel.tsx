import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { TextAreaField } from "../components/TextAreaField";
import { ApiError, getErrorMessage } from "../lib/api";
import type { PostOffice } from "./types";
import { useI18n } from "../i18n/I18nContext";

interface OfficeValues {
  postIndex: string;
  city: string;
  address: string;
  phone: string;
  isWarehouse: boolean;
}

type CreateOfficeValues = Omit<OfficeValues, "phone">;

const EMPTY_NEW_OFFICE: CreateOfficeValues = {
  postIndex: "",
  city: "",
  address: "",
  isWarehouse: false,
};

export function AdminOfficesPanel({
  request,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}) {
  const { language, t } = useI18n();
  const [offices, setOffices] = useState<PostOffice[]>([]);
  const [edits, setEdits] = useState<Record<string, OfficeValues>>({});
  const [draft, setDraft] = useState<CreateOfficeValues>(EMPTY_NEW_OFFICE);
  const [postIndex, setPostIndex] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [warehouseNoticeCity, setWarehouseNoticeCity] = useState("");

  const load = useCallback(
    async (filters = { postIndex, city, address, phone }) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (filters.postIndex.trim())
          params.set("postIndex", filters.postIndex.trim());
        if (filters.city.trim()) params.set("city", filters.city.trim());
        if (filters.address.trim())
          params.set("address", filters.address.trim());
        if (filters.phone.trim()) params.set("phone", filters.phone.trim());
        const query = params.size ? `?${params.toString()}` : "";
        const result = await request<{ offices: PostOffice[] }>(
          `/admin/offices${query}`,
        );
        setOffices(result.offices);
        setEdits({});
      } catch (caught) {
        setError(t(getErrorMessage(caught)));
      } finally {
        setLoading(false);
      }
    },
    [address, city, phone, postIndex, request],
  );

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!warehouseNoticeCity) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setWarehouseNoticeCity("");
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [warehouseNoticeCity]);

  const valuesFor = (office: PostOffice): OfficeValues =>
    edits[office.id] ?? {
      postIndex: office.postIndex,
      city: office.city ?? "",
      address: office.address,
      phone: office.phone ?? "",
      isWarehouse: office.isWarehouse,
    };

  const setOfficeField = (
    office: PostOffice,
    field: keyof OfficeValues,
    value: string | boolean,
  ) => {
    setEdits((current) => ({
      ...current,
      [office.id]: { ...valuesFor(office), [field]: value },
    }));
    setMessage("");
  };

  const createOffice = async (event: FormEvent) => {
    event.preventDefault();
    const submittedCity = draft.city.trim();
    setBusy("create");
    setError("");
    setMessage("");
    try {
      await request("/admin/offices", {
        method: "POST",
        body: JSON.stringify({
          postIndex: draft.postIndex,
          city: submittedCity || null,
          address: draft.address,
          isWarehouse: draft.isWarehouse,
        }),
      });
      setDraft(EMPTY_NEW_OFFICE);
      setMessage(t("Post office created."));
      await load();
    } catch (caught) {
      if (
        caught instanceof ApiError &&
        caught.code === "FIRST_OFFICE_MUST_BE_WAREHOUSE"
      ) {
        setWarehouseNoticeCity(submittedCity);
      } else {
        setError(t(getErrorMessage(caught)));
      }
    } finally {
      setBusy("");
    }
  };

  const saveOffice = async (office: PostOffice) => {
    const values = valuesFor(office);
    setBusy(`${office.id}:save`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/offices/${office.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          postIndex: values.postIndex,
          city: values.city.trim() || null,
          address: values.address,
          phone: values.phone.trim() || null,
          isWarehouse: values.isWarehouse,
        }),
      });
      setMessage(
        t("Post office {postIndex} updated.", { postIndex: values.postIndex }),
      );
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const deleteOffice = async (office: PostOffice) => {
    if (
      !window.confirm(
        t("Delete post office {postIndex}?", { postIndex: office.postIndex }),
      )
    )
      return;
    setBusy(`${office.id}:delete`);
    setError("");
    setMessage("");
    try {
      await request(`/admin/offices/${office.id}`, { method: "DELETE" });
      setMessage(
        t("Post office {postIndex} deleted.", { postIndex: office.postIndex }),
      );
      await load();
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setBusy("");
    }
  };

  const clearFilters = () => {
    setPostIndex("");
    setCity("");
    setAddress("");
    setPhone("");
    void load({ postIndex: "", city: "", address: "", phone: "" });
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-offices-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">{t("Post office management")}</span>
          <h2 id="admin-offices-title">{t("Post offices")}</h2>
          <p>
            {t(
              "Create locations and keep postal indexes, addresses, and contact numbers current.",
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
        className="admin-filters office-filters"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <FormField
          label="Postal index"
          value={postIndex}
          onChange={(event) => setPostIndex(event.target.value)}
          placeholder="220000"
        />
        <FormField
          label="City"
          value={city}
          onChange={(event) => setCity(event.target.value)}
          placeholder="Minsk"
        />
        <FormField
          label="Address contains"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Street or city"
        />
        <FormField
          label="Phone contains"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="Phone number"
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

      <form className="admin-create-card" onSubmit={createOffice}>
        <div className="admin-create-heading">
          <span className="form-eyebrow">{t("New location")}</span>
          <h3>{t("Add a post office")}</h3>
        </div>
        <div className="admin-create-fields">
          <FormField
            label="Postal index"
            value={draft.postIndex}
            maxLength={32}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                postIndex: event.target.value,
              }))
            }
            required
          />
          <FormField
            label="City"
            value={draft.city}
            maxLength={120}
            onChange={(event) =>
              setDraft((current) => ({ ...current, city: event.target.value }))
            }
            required
          />
          <TextAreaField
            className="admin-create-address"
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
            required
          />
          <label className="admin-warehouse-toggle">
            <input
              type="checkbox"
              checked={draft.isWarehouse}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  isWarehouse: event.target.checked,
                }))
              }
            />
            <span className="admin-warehouse-toggle-control" aria-hidden="true" />
            <span>{t("Warehouse")}</span>
          </label>
        </div>
        <Button type="submit" loading={busy === "create"}>
          {t("Create post office")}
        </Button>
      </form>

      {!loading && offices.length === 0 && (
        <div className="admin-empty">
          {t("No post offices match these filters.")}
        </div>
      )}
      <div className="admin-card-grid office-card-grid">
        {offices.map((office) => {
          const values = valuesFor(office);
          const dirty =
            values.postIndex !== office.postIndex ||
            values.city !== (office.city ?? "") ||
            values.address !== office.address ||
            values.phone !== (office.phone ?? "") ||
            values.isWarehouse !== office.isWarehouse;
          return (
            <article className="admin-card" key={office.id}>
              <header className="admin-card-header">
                <div>
                  <span className="admin-role">{t("Post office")}</span>
                  {office.isWarehouse && (
                    <span className="admin-role admin-role-warehouse_operator">
                      {t("Warehouse")}
                    </span>
                  )}
                  <h3>{office.postIndex}</h3>
                  <p>
                    {t("Created {date}", {
                      date: new Date(office.createdAt).toLocaleDateString(
                        language === "ru" ? "ru-RU" : "en-GB",
                      ),
                    })}
                  </p>
                </div>
              </header>
              <FormField
                label="Postal index"
                value={values.postIndex}
                maxLength={32}
                onChange={(event) =>
                  setOfficeField(office, "postIndex", event.target.value)
                }
              />
              <FormField
                label="City"
                value={values.city}
                maxLength={120}
                onChange={(event) =>
                  setOfficeField(office, "city", event.target.value)
                }
              />
              <TextAreaField
                label="Address"
                value={values.address}
                maxLength={500}
                rows={3}
                onChange={(event) =>
                  setOfficeField(office, "address", event.target.value)
                }
              />
              <FormField
                label="Phone number"
                type="tel"
                value={values.phone}
                maxLength={32}
                onChange={(event) =>
                  setOfficeField(office, "phone", event.target.value)
                }
              />
              <label className="admin-warehouse-toggle">
                <input
                  type="checkbox"
                  checked={values.isWarehouse}
                  onChange={(event) =>
                    setOfficeField(office, "isWarehouse", event.target.checked)
                  }
                />
                <span
                  className="admin-warehouse-toggle-control"
                  aria-hidden="true"
                />
                <span>{t("Warehouse")}</span>
              </label>
              <div className="admin-card-actions">
                <Button
                  loading={busy === `${office.id}:save`}
                  disabled={!dirty}
                  onClick={() => void saveOffice(office)}
                >
                  {t("Save changes")}
                </Button>
                <Button
                  variant="danger"
                  loading={busy === `${office.id}:delete`}
                  onClick={() => void deleteOffice(office)}
                >
                  {t("Delete")}
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {warehouseNoticeCity && (
        <div
          className="postal-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setWarehouseNoticeCity("");
            }
          }}
        >
          <section
            className="postal-dialog admin-warehouse-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="warehouse-required-title"
            aria-describedby="warehouse-required-description"
          >
            <header className="postal-dialog-header">
              <div>
                <span className="form-eyebrow">{t("Warehouse required")}</span>
                <h2 id="warehouse-required-title">
                  {t("This city needs a warehouse")}
                </h2>
              </div>
            </header>
            <p id="warehouse-required-description">
              {t(
                "There are no warehouses in {city}. The first post office in a city must be marked as a warehouse.",
                { city: warehouseNoticeCity },
              )}
            </p>
            <div className="admin-warehouse-dialog-actions">
              <Button
                onClick={() => {
                  setDraft((current) => ({
                    ...current,
                    isWarehouse: true,
                  }));
                  setWarehouseNoticeCity("");
                }}
              >
                {t("Mark as warehouse")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setWarehouseNoticeCity("")}
              >
                {t("Close")}
              </Button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
