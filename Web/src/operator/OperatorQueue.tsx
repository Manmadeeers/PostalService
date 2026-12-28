import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { PackageIcon } from "../components/Icons";
import { SelectField } from "../components/SelectField";
import { getErrorMessage } from "../lib/api";
import { PostalItemStatusBadge } from "../postal-items/PostalItemStatusBadge";
import {
  POSTAL_ITEM_STATUSES,
  formatDateTime,
  formatWeight,
  statusLabel,
  type PostalItemStatusCode,
} from "../postal-items/types";
import { OperatorItemDialog } from "./OperatorItemDialog";
import {
  directionLabel,
  itemOfficeLabel,
  type OperatorDirection,
  type OperatorPostalItem,
  type OperatorPostalItemDetail,
  type OperatorPostalItemListResponse,
} from "./types";
import { useI18n } from "../i18n/I18nContext";

interface Filters {
  direction: OperatorDirection;
  status: "" | PostalItemStatusCode;
  tracking: string;
  participant: string;
}

const INITIAL_FILTERS: Filters = {
  direction: "all",
  status: "",
  tracking: "",
  participant: "",
};
const PAGE_SIZE = 20;

export function OperatorQueue({
  officeId,
  request,
  reloadKey,
  onItemUpdated,
}: {
  officeId: string | null;
  request<T>(path: string, init?: RequestInit): Promise<T>;
  reloadKey?: number;
  onItemUpdated?(): void;
}) {
  const { language, t } = useI18n();
  const admin = officeId === null;
  const itemsPath = admin ? "/admin/postal-items" : "/operator/postal-items";
  const [draft, setDraft] = useState<Filters>(INITIAL_FILTERS);
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<OperatorPostalItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<OperatorPostalItemDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        direction: filters.direction,
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (filters.status) params.set("status", filters.status);
      if (filters.tracking) params.set("tracking", filters.tracking);
      if (filters.participant) params.set("participant", filters.participant);
      const result = await request<OperatorPostalItemListResponse>(
        `${itemsPath}?${params.toString()}`,
      );
      if (page > 1 && page > result.pagination.pages) {
        setPage(Math.max(1, result.pagination.pages));
        return;
      }
      setItems(result.items);
      setPagination(result.pagination);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading(false);
    }
  }, [filters, page, request, itemsPath]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setFilters({
      ...draft,
      tracking: draft.tracking.trim(),
      participant: draft.participant.trim(),
    });
  };

  const clearFilters = () => {
    setDraft(INITIAL_FILTERS);
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const openDetail = async (item: OperatorPostalItem) => {
    setDetailOpen(true);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      setDetail(
        await request<OperatorPostalItemDetail>(
          `${itemsPath}/${item.id}`,
        ),
      );
    } catch (caught) {
      setDetailError(t(getErrorMessage(caught)));
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = useCallback(() => {
    setDetailOpen(false);
    setDetail(null);
    setDetailError("");
  }, []);

  const updated = (updatedDetail: OperatorPostalItemDetail) => {
    setDetail(updatedDetail);
    setItems((current) =>
      current.map((item) =>
        item.id === updatedDetail.item.id ? updatedDetail.item : item,
      ),
    );
    if (onItemUpdated) onItemUpdated();
    else void load();
  };

  return (
    <section className="postal-panel operator-queue" aria-labelledby="operator-queue-title">
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t(admin ? "All post offices" : "Office queue")}</span>
          <h2 id="operator-queue-title">{t("Postal items")}</h2>
          <p>
            {t(
              admin
                ? "Search across all offices, review tracking history, and update item status."
                : "Review items visible to your post office and record their next status.",
            )}
          </p>
        </div>
        <Button variant="secondary" loading={loading} onClick={() => void load()}>
          {t("Refresh")}
        </Button>
      </header>

      <form className="operator-filters" onSubmit={applyFilters}>
        {!admin && (
          <SelectField
            label="Queue"
            value={draft.direction}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                direction: event.target.value as OperatorDirection,
              }))
            }
          >
            {(["all", "current", "incoming", "outgoing"] as const).map(
              (direction) => (
                <option key={direction} value={direction}>
                  {t(directionLabel(direction))}
                </option>
              ),
            )}
          </SelectField>
        )}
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
            <option key={status} value={status}>{t(statusLabel(status))}</option>
          ))}
        </SelectField>
        <FormField
          label="Tracking number"
          value={draft.tracking}
          maxLength={32}
          placeholder="PS…"
          onChange={(event) =>
            setDraft((current) => ({ ...current, tracking: event.target.value }))
          }
        />
        <FormField
          label="Sender or recipient"
          value={draft.participant}
          maxLength={320}
          placeholder="Name or email"
          onChange={(event) =>
            setDraft((current) => ({ ...current, participant: event.target.value }))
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
          <p>
            {t(
              admin
                ? "No postal items match these filters."
                : "There are no office items matching the selected filters.",
            )}
          </p>
        </div>
      )}

      <div className="operator-item-grid">
        {items.map((item) => (
          <article className="operator-item-card" key={item.id}>
            <header>
              {officeId !== null && (
                <span className="postal-scope-chip">
                  {t(itemOfficeLabel(item, officeId))}
                </span>
              )}
              <PostalItemStatusBadge status={item.status} />
            </header>
            <div className="postal-item-number">
              <PackageIcon />
              <div>
                <span>{t(item.type.name)}</span>
                <h3>{item.trackingNumber}</h3>
              </div>
            </div>
            <dl className="operator-card-parties">
              <div><dt>{t("Sender")}</dt><dd>{item.sender.fullName}</dd></div>
              <div><dt>{t("Recipient")}</dt><dd>{item.recipient.fullName}</dd></div>
            </dl>
            <dl className="postal-card-details">
              <div><dt>{t("Current office")}</dt><dd>{item.currentOffice.postIndex}</dd></div>
              <div><dt>{t("Weight")}</dt><dd>{formatWeight(item.weightGrams, language)}</dd></div>
              <div><dt>{t("Updated")}</dt><dd>{formatDateTime(item.updatedAt, language)}</dd></div>
              <div>
                <dt>{t("Available actions")}</dt>
                <dd>{item.allowedTransitions.length || t("None")}</dd>
              </div>
            </dl>
            <div className="postal-card-route">
              <span>{item.originOffice.postIndex}</span>
              <span aria-hidden="true" />
              <span>{item.destinationOffice.postIndex}</span>
            </div>
            <Button variant="secondary" fullWidth onClick={() => void openDetail(item)}>
              {t("View and process")}
            </Button>
          </article>
        ))}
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
          <span>{t("Page {page} of {pages} · {total} items", { page: pagination.page, pages: pagination.pages, total: pagination.total })}</span>
          <Button
            variant="secondary"
            disabled={page >= pagination.pages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            {t("Next")}
          </Button>
        </nav>
      )}

      <OperatorItemDialog
        itemsPath={itemsPath}
        open={detailOpen}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        request={request}
        onClose={closeDetail}
        onUpdated={updated}
      />
    </section>
  );
}
