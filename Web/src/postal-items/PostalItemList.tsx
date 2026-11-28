import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PackageIcon } from "../components/Icons";
import { SelectField } from "../components/SelectField";
import { getErrorMessage } from "../lib/api";
import { PostalItemDetailDialog } from "./PostalItemDetailDialog";
import { PostalItemStatusBadge } from "./PostalItemStatusBadge";
import {
  POSTAL_ITEM_STATUSES,
  formatDateTime,
  formatWeight,
  statusLabel,
  type PostalItem,
  type PostalItemDetail,
  type PostalItemListResponse,
  type PostalItemScope,
  type PostalItemStatusCode,
} from "./types";
import { useI18n } from "../i18n/I18nContext";

interface Filters {
  scope: PostalItemScope;
  status: "" | PostalItemStatusCode;
  tracking: string;
}

const INITIAL_FILTERS: Filters = { scope: "all", status: "", tracking: "" };
const PAGE_SIZE = 12;

export function PostalItemList({
  request,
  reloadKey,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  reloadKey: number;
}) {
  const { language, t } = useI18n();
  const [draft, setDraft] = useState<Filters>(INITIAL_FILTERS);
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PostalItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<PostalItemDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        scope: filters.scope,
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (filters.status) params.set("status", filters.status);
      if (filters.tracking.trim()) params.set("tracking", filters.tracking.trim());
      const result = await request<PostalItemListResponse>(
        `/postal-items?${params.toString()}`,
      );
      setItems(result.items);
      setPagination(result.pagination);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [filters, page, request]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draft, tracking: draft.tracking.trim() });
  };

  const clearFilters = () => {
    setDraft(INITIAL_FILTERS);
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const openDetail = async (item: PostalItem) => {
    setDetailOpen(true);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      setDetail(await request<PostalItemDetail>(`/postal-items/${item.id}`));
    } catch (caught) {
      setDetailError(t(getErrorMessage(caught)));
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = useCallback(() => {
    if (cancelling) return;
    setDetailOpen(false);
    setDetail(null);
    setDetailError("");
  }, [cancelling]);

  const cancelItem = async () => {
    if (!detail?.item) return;
    const trackingNumber = detail.item.trackingNumber;
    if (!window.confirm(t("Cancel postal item {trackingNumber}?", { trackingNumber }))) return;
    setCancelling(true);
    setDetailError("");
    try {
      const updated = await request<PostalItemDetail>(
        `/postal-items/${detail.item.id}/cancel`,
        { method: "POST" },
      );
      setDetail(updated);
      setItems((current) =>
        current.map((item) =>
          item.id === updated.item.id ? updated.item : item,
        ),
      );
    } catch (caught) {
      setDetailError(t(getErrorMessage(caught)));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="postal-panel" aria-labelledby="postal-items-list-title">
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("Client items")}</span>
          <h2 id="postal-items-list-title">{t("My postal items")}</h2>
          <p>{t("View items you sent or received and open their tracking history.")}</p>
        </div>
        <Button variant="secondary" loading={loading} onClick={() => void load()}>
          {t("Refresh")}
        </Button>
      </header>

      <form className="postal-filters" onSubmit={applyFilters}>
        <SelectField
          label="View"
          value={draft.scope}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              scope: event.target.value as PostalItemScope,
            }))
          }
        >
          <option value="all">{t("All items")}</option>
          <option value="sent">{t("Sent")}</option>
          <option value="received">{t("Received")}</option>
        </SelectField>
        <SelectField
          label="Status"
          value={draft.status}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              status: event.target.value as Filters["status"],
            }))
          }
        >
          <option value="">{t("All statuses")}</option>
          {POSTAL_ITEM_STATUSES.map((status) => (
            <option value={status} key={status}>{t(statusLabel(status))}</option>
          ))}
        </SelectField>
        <FormField
          label="Tracking number contains"
          value={draft.tracking}
          maxLength={32}
          placeholder="PS…"
          onChange={(event) =>
            setDraft((current) => ({ ...current, tracking: event.target.value }))
          }
        />
        <div className="postal-filter-actions">
          <Button type="submit">{t("Apply")}</Button>
          <Button type="button" variant="quiet" onClick={clearFilters}>{t("Clear")}</Button>
        </div>
      </form>

      {error && <Feedback tone="error">{error}</Feedback>}

      {!loading && !error && items.length === 0 && (
        <div className="postal-empty">
          <PackageIcon />
          <strong>{t("No postal items found")}</strong>
          <p>{t("Change the filters or create a new postal item.")}</p>
        </div>
      )}

      <div className="postal-item-grid">
        {items.map((item) => {
          const otherParty = item.scope === "sent" ? item.recipient : item.sender;
          return (
            <article className="postal-item-card" key={item.id}>
              <header>
                <span className="postal-scope-chip">
                  {t(item.scope === "sent" ? "Sent" : "Received")}
                </span>
                <PostalItemStatusBadge status={item.status} />
              </header>
              <div className="postal-item-number">
                <PackageIcon />
                <div>
                  <span>{t(item.type.name)}</span>
                  <h3>{item.trackingNumber}</h3>
                </div>
              </div>
              <dl className="postal-card-details">
                <div>
                  <dt>{t(item.scope === "sent" ? "Recipient" : "Sender")}</dt>
                  <dd>{otherParty.fullName}</dd>
                </div>
                <div>
                  <dt>{t("Current office")}</dt>
                  <dd>{item.currentOffice.postIndex}</dd>
                </div>
                <div>
                  <dt>{t("Weight")}</dt>
                  <dd>{formatWeight(item.weightGrams, language)}</dd>
                </div>
                <div>
                  <dt>{t("Created")}</dt>
                  <dd>{formatDateTime(item.createdAt, language)}</dd>
                </div>
              </dl>
              <div className="postal-card-route">
                <span>{item.originOffice.postIndex}</span>
                <span aria-hidden="true" />
                <span>{item.destinationOffice.postIndex}</span>
              </div>
              <Button variant="secondary" fullWidth onClick={() => void openDetail(item)}>
                {t("View details")}
              </Button>
            </article>
          );
        })}
      </div>

      {pagination.pages > 1 && (
        <nav className="postal-pagination" aria-label={t("Postal items pages")}>
          <Button
            variant="secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t("Previous")}
          </Button>
          <span>{t("Page {page} of {pages}", { page: pagination.page, pages: pagination.pages })}</span>
          <Button
            variant="secondary"
            disabled={page >= pagination.pages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            {t("Next")}
          </Button>
        </nav>
      )}

      <PostalItemDetailDialog
        open={detailOpen}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        cancelling={cancelling}
        onClose={closeDetail}
        onCancel={() => void cancelItem()}
      />
    </section>
  );
}
