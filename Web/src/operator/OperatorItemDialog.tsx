import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { BuildingIcon, PackageIcon, UserIcon } from "../components/Icons";
import { SelectField } from "../components/SelectField";
import { TextAreaField } from "../components/TextAreaField";
import { getErrorMessage } from "../lib/api";
import { PostalItemStatusBadge } from "../postal-items/PostalItemStatusBadge";
import { TrackingTimeline } from "../postal-items/TrackingTimeline";
import {
  carrierStatusLabel,
  formatDateTime,
  formatWeight,
  paymentMethodLabel,
  statusLabel,
} from "../postal-items/types";
import type { OperatorPostalItemDetail, OperatorTargetStatus } from "./types";
import { useI18n } from "../i18n/I18nContext";

export function OperatorItemDialog({
  open,
  detail,
  loading,
  error,
  request,
  onClose,
  onUpdated,
}: {
  open: boolean;
  detail: OperatorPostalItemDetail | null;
  loading: boolean;
  error: string;
  request<T>(path: string, init?: RequestInit): Promise<T>;
  onClose(): void;
  onUpdated(detail: OperatorPostalItemDetail): void;
}) {
  const { language, t } = useI18n();
  const [nextStatus, setNextStatus] = useState<OperatorTargetStatus | "">("");
  const [comment, setComment] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState(false);

  const item = detail?.item;
  const availableTransitions: OperatorTargetStatus[] = item
    ? [
        ...(item.canHandoffToCarrier
          ? (["handed_to_contractor"] as const)
          : []),
        ...item.allowedTransitions,
      ]
    : [];

  useEffect(() => {
    setNextStatus(availableTransitions[0] ?? "");
    setComment("");
    setActionError("");
    setMessage("");
  }, [item?.id, item?.status.code, item?.carrierAssignment?.status]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !updating) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose, open, updating]);

  if (!open) return null;

  const updateStatus = async (event: FormEvent) => {
    event.preventDefault();
    if (!item || !nextStatus) return;
    setActionError("");
    setMessage("");
    const normalizedComment = comment.trim();
    if (
      (nextStatus === "rejected" || nextStatus === "returned") &&
      !normalizedComment
    ) {
      setActionError(
        t("Add a comment before marking this item as {status}.", {
          status: t(statusLabel(nextStatus)).toLowerCase(),
        }),
      );
      return;
    }
    setUpdating(true);
    try {
      if (nextStatus === "handed_to_contractor") {
        const updated = await request<
          OperatorPostalItemDetail & {
            action: "handed_off" | "reassigned" | "unassigned";
          }
        >(`/operator/postal-items/${item.id}/carrier-handoff`, {
          method: "POST",
        });
        onUpdated(updated);
        setNextStatus(updated.item.allowedTransitions[0] ?? "");
        setComment("");
        setMessage(
          t(
            updated.action === "handed_off"
              ? "Parcel handed to the assigned carrier."
              : updated.action === "reassigned"
                ? "The previous trip was unavailable. The parcel was reassigned to the next suitable trip."
                : "The previous trip was unavailable and no replacement trip was found.",
          ),
        );
        return;
      }
      const updated = await request<OperatorPostalItemDetail>(
        `/operator/postal-items/${item.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: nextStatus,
            comment: normalizedComment || null,
          }),
        },
      );
      onUpdated(updated);
      setNextStatus(updated.item.allowedTransitions[0] ?? "");
      setComment("");
      setMessage(
        t("Item updated to {status}.", {
          status: t(statusLabel(updated.item.status.code)).toLocaleLowerCase(
            language === "ru" ? "ru-RU" : "en-GB",
          ),
        }),
      );
    } catch (caught) {
      setActionError(t(getErrorMessage(caught)));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      className="postal-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !updating) onClose();
      }}
    >
      <section
        className="postal-dialog operator-item-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="operator-item-title"
      >
        <header className="postal-dialog-header">
          <div>
            <span className="form-eyebrow">{t("Office item")}</span>
            <h2 id="operator-item-title">
              {item?.trackingNumber ?? t("Item details")}
            </h2>
          </div>
          <Button variant="secondary" disabled={updating} onClick={onClose}>
            {t("Close")}
          </Button>
        </header>

        {loading && (
          <div
            className="large-loader"
            aria-label={t("Loading item details")}
          />
        )}
        {error && <Feedback tone="error">{error}</Feedback>}

        {item && detail && (
          <>
            <div className="postal-detail-summary">
              <div>
                <PostalItemStatusBadge status={item.status} />
                <strong>{t(item.type.name)}</strong>
                <span>
                  {t("Updated {date}", {
                    date: formatDateTime(item.updatedAt, language),
                  })}
                </span>
              </div>
              <dl>
                <div>
                  <dt>{t("Weight")}</dt>
                  <dd>{formatWeight(item.weightGrams, language)}</dd>
                </div>
                <div>
                  <dt>{t("Declared value")}</dt>
                  <dd>{item.declaredValue}</dd>
                </div>
                <div>
                  <dt>{t("Payment")}</dt>
                  <dd>{t(paymentMethodLabel(item.paymentMethod))}</dd>
                </div>
                <div>
                  <dt>{t("Created")}</dt>
                  <dd>{formatDateTime(item.createdAt, language)}</dd>
                </div>
              </dl>
            </div>

            <div className="postal-detail-grid">
              <article className="postal-detail-card">
                <span className="postal-detail-icon">
                  <UserIcon />
                </span>
                <div>
                  <span className="form-eyebrow">{t("Sender")}</span>
                  <h3>{item.sender.fullName}</h3>
                  <p>{item.sender.email}</p>
                  <p>{item.sender.phone ?? t("Phone not provided")}</p>
                  <p>{item.sender.address ?? t("Address not provided")}</p>
                </div>
              </article>
              <article className="postal-detail-card">
                <span className="postal-detail-icon">
                  <UserIcon />
                </span>
                <div>
                  <span className="form-eyebrow">{t("Recipient")}</span>
                  <h3>{item.recipient.fullName}</h3>
                  <p>{item.recipient.email ?? t("Email not provided")}</p>
                  <p>{item.recipient.phone ?? t("Phone not provided")}</p>
                  <p>{item.recipient.address ?? t("Address not provided")}</p>
                </div>
              </article>
            </div>

            <article className="postal-route-card">
              <span className="postal-detail-icon">
                <BuildingIcon />
              </span>
              <div className="postal-route-points">
                <div>
                  <span>{t("Origin")}</span>
                  <strong>{item.originOffice.postIndex}</strong>
                  <p>{item.originOffice.address}</p>
                </div>
                <div>
                  <span>{t("Current office")}</span>
                  <strong>{item.currentOffice.postIndex}</strong>
                  <p>{item.currentOffice.address}</p>
                </div>
                {item.warehouseOffice && (
                  <div>
                    <span>{t("Warehouse")}</span>
                    <strong>{item.warehouseOffice.postIndex}</strong>
                    <p>{item.warehouseOffice.address}</p>
                  </div>
                )}
                <div>
                  <span>{t("Destination")}</span>
                  <strong>{item.destinationOffice.postIndex}</strong>
                  <p>{item.destinationOffice.address}</p>
                </div>
              </div>
            </article>

            {item.carrierAssignment && (
              <article className="carrier-assignment-card">
                <span className="form-eyebrow">{t("Assigned carrier")}</span>
                <dl className="postal-card-details">
                  <div>
                    <dt>{t("Contractor")}</dt>
                    <dd>
                      {item.carrierAssignment.organizationName ??
                        t("Contractor")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Flight")}</dt>
                    <dd>{item.carrierAssignment.flightNumber}</dd>
                  </div>
                  <div>
                    <dt>{t("Departure")}</dt>
                    <dd>
                      {formatDateTime(
                        item.carrierAssignment.departureAt,
                        language,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Estimated delivery")}</dt>
                    <dd>
                      {formatDateTime(
                        item.carrierAssignment.estimatedDeliveryAt,
                        language,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Carrier status")}</dt>
                    <dd>
                      {t(carrierStatusLabel(item.carrierAssignment.status))}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Reward")}</dt>
                    <dd>{item.carrierAssignment.reward}</dd>
                  </div>
                  <div>
                    <dt>{t("Shipping cost")}</dt>
                    <dd>{item.carrierAssignment.shippingCost}</dd>
                  </div>
                </dl>
              </article>
            )}

            <section className="postal-history-section">
              <div className="postal-section-title">
                <PackageIcon />
                <div>
                  <span className="form-eyebrow">{t("Audit trail")}</span>
                  <h3>{t("Tracking events")}</h3>
                </div>
              </div>
              <TrackingTimeline
                history={detail.history.map((event) => ({
                  ...event,
                  actorName: event.actor?.fullName ?? null,
                }))}
              />
            </section>

            <section
              className="operator-status-panel"
              aria-labelledby="operator-status-title"
            >
              <header>
                <span className="form-eyebrow">{t("Item action")}</span>
                <h3 id="operator-status-title">{t("Update status")}</h3>
              </header>
              {availableTransitions.length === 0 ? (
                <p className="operator-no-actions">
                  {t(
                    "No status actions are available for this item at your post office.",
                  )}
                </p>
              ) : (
                <form className="operator-status-form" onSubmit={updateStatus}>
                  <SelectField
                    label="New status"
                    value={nextStatus}
                    disabled={updating}
                    onChange={(event) => {
                      setNextStatus(event.target.value as OperatorTargetStatus);
                      setActionError("");
                      setMessage("");
                    }}
                  >
                    {availableTransitions.map((status) => (
                      <option key={status} value={status}>
                        {t(statusLabel(status))}
                      </option>
                    ))}
                  </SelectField>
                  <TextAreaField
                    label="Operator comment"
                    value={comment}
                    rows={3}
                    maxLength={1000}
                    disabled={updating}
                    hint={
                      nextStatus === "rejected" || nextStatus === "returned"
                        ? "Required for rejected and returned items."
                        : "Optional note added to the tracking history."
                    }
                    onChange={(event) => setComment(event.target.value)}
                  />
                  {actionError && (
                    <Feedback tone="error">{actionError}</Feedback>
                  )}
                  {message && <Feedback tone="success">{message}</Feedback>}
                  <Button type="submit" loading={updating}>
                    {t("Update item status")}
                  </Button>
                </form>
              )}
            </section>
          </>
        )}
      </section>
    </div>
  );
}
