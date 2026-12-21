import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { BuildingIcon } from "../components/Icons";
import { PortalHeader } from "../components/PortalHeader";
import { useI18n } from "../i18n/I18nContext";
import { getErrorMessage } from "../lib/api";
import type { ClientPostOffice } from "../postal-items/types";

export function PostOfficesPage() {
  const { authRequest } = useAuth();
  const { t } = useI18n();
  const [offices, setOffices] = useState<ClientPostOffice[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const load = async () => {
      try {
        const result = await authRequest<{ offices: ClientPostOffice[] }>(
          "/post-offices",
        );
        if (active) setOffices(result.offices);
      } catch (caught) {
        if (active) setError(getErrorMessage(caught));
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [authRequest, reloadKey]);

  const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filteredOffices = offices.filter((office) => {
    const details = [office.postIndex, office.city, office.address, office.phone]
      .join(" ")
      .toLocaleLowerCase();
    return terms.every((term) => details.includes(term));
  });

  return (
    <main className="postal-page">
      <PortalHeader
        links={[{ label: "My account", to: "/account" }]}
        showPostOfficesLink={false}
      />
      <div className="postal-content">
        <section className="postal-hero">
          <div>
            <span className="eyebrow">{t("Postal network")}</span>
            <h1>{t("Post offices")}</h1>
            <p>{t("Find registered post offices and their contact details.")}</p>
          </div>
          <span className="postal-hero-icon" aria-hidden="true">
            <BuildingIcon />
          </span>
        </section>

        <section className="postal-panel" aria-label={t("Post offices")}>
          <div className="office-directory-filters">
            <FormField
              label="Search post offices"
              type="search"
              placeholder="City, postal index, address, or phone"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSearch("")}
              >
                {t("Clear")}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              loading={loading}
              onClick={() => setReloadKey((current) => current + 1)}
            >
              {t("Refresh")}
            </Button>
          </div>

          {error && <Feedback tone="error">{t(error)}</Feedback>}
          {loading && (
            <div className="large-loader" aria-label={t("Loading…")} />
          )}
          {!loading && !error && (
            <>
              <p className="office-directory-count" aria-live="polite">
                {t("Showing {shown} of {total} post offices", {
                  shown: filteredOffices.length,
                  total: offices.length,
                })}
              </p>
              {filteredOffices.length === 0 ? (
                <div className="postal-empty">
                  <BuildingIcon />
                  <strong>
                    {t(
                      offices.length === 0
                        ? "No post offices are registered."
                        : "No post offices match these filters.",
                    )}
                  </strong>
                </div>
              ) : (
                <div className="postal-item-grid">
                  {filteredOffices.map((office) => (
                    <article
                      className="postal-item-card office-directory-card"
                      key={office.id}
                    >
                      <header>
                        <div className="postal-item-number">
                          <BuildingIcon />
                          <div>
                            <span>{t("Postal index")}</span>
                            <h3>{office.postIndex}</h3>
                          </div>
                        </div>
                        {office.isWarehouse && (
                          <span className="postal-scope-chip">
                            {t("Warehouse")}
                          </span>
                        )}
                      </header>
                      <dl className="postal-card-details">
                        <div>
                          <dt>{t("City")}</dt>
                          <dd>{office.city || t("Not specified")}</dd>
                        </div>
                        <div>
                          <dt>{t("Phone number")}</dt>
                          <dd>{office.phone || t("Not specified")}</dd>
                        </div>
                        <div className="office-directory-address">
                          <dt>{t("Address")}</dt>
                          <dd>{office.address}</dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
