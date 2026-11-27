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
  formatDateTime,
  formatWeight,
  paymentMethodLabel,
  statusLabel,
} from "../postal-items/types";
import type {
  OperatorPostalItemDetail,
  OperatorTargetStatus,
} from "./types";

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
  const [nextStatus, setNextStatus] = useState<OperatorTargetStatus | "">("");
  const [comment, setComment] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState(false);

  const item = detail?.item;

  useEffect(() => {
    setNextStatus(item?.allowedTransitions[0] ?? "");
    setComment("");
    setActionError("");
    setMessage("");
  }, [item?.id]);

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
      setActionError(`Add a comment before marking this item as ${statusLabel(nextStatus).toLowerCase()}.`);
      return;
    }
    setUpdating(true);
    try {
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
      setMessage(`Item updated to ${updated.item.status.name.toLowerCase()}.`);
    } catch (caught) {
      setActionError(getErrorMessage(caught));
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
            <span className="form-eyebrow">Office item</span>
            <h2 id="operator-item-title">
              {item?.trackingNumber ?? "Item details"}
            </h2>
          </div>
          <Button variant="secondary" disabled={updating} onClick={onClose}>
            Close
          </Button>
        </header>

        {loading && <div className="large-loader" aria-label="Loading item details" />}
        {error && <Feedback tone="error">{error}</Feedback>}

        {item && detail && (
          <>
            <div className="postal-detail-summary">
              <div>
                <PostalItemStatusBadge status={item.status} />
                <strong>{item.type.name}</strong>
                <span>Updated {formatDateTime(item.updatedAt)}</span>
              </div>
              <dl>
                <div><dt>Weight</dt><dd>{formatWeight(item.weightGrams)}</dd></div>
                <div><dt>Declared value</dt><dd>{item.declaredValue}</dd></div>
                <div><dt>Payment</dt><dd>{paymentMethodLabel(item.paymentMethod)}</dd></div>
                <div><dt>Created</dt><dd>{formatDateTime(item.createdAt)}</dd></div>
              </dl>
            </div>

            <div className="postal-detail-grid">
              <article className="postal-detail-card">
                <span className="postal-detail-icon"><UserIcon /></span>
                <div>
                  <span className="form-eyebrow">Sender</span>
                  <h3>{item.sender.fullName}</h3>
                  <p>{item.sender.email}</p>
                  <p>{item.sender.phone ?? "Phone not provided"}</p>
                  <p>{item.sender.address ?? "Address not provided"}</p>
                </div>
              </article>
              <article className="postal-detail-card">
                <span className="postal-detail-icon"><UserIcon /></span>
                <div>
                  <span className="form-eyebrow">Recipient</span>
                  <h3>{item.recipient.fullName}</h3>
                  <p>{item.recipient.email ?? "Email not provided"}</p>
                  <p>{item.recipient.phone ?? "Phone not provided"}</p>
                  <p>{item.recipient.address ?? "Address not provided"}</p>
                </div>
              </article>
            </div>

            <article className="postal-route-card">
              <span className="postal-detail-icon"><BuildingIcon /></span>
              <div className="postal-route-points">
                <div><span>Origin</span><strong>{item.originOffice.postIndex}</strong><p>{item.originOffice.address}</p></div>
                <div><span>Current office</span><strong>{item.currentOffice.postIndex}</strong><p>{item.currentOffice.address}</p></div>
                <div><span>Destination</span><strong>{item.destinationOffice.postIndex}</strong><p>{item.destinationOffice.address}</p></div>
              </div>
            </article>

            <section className="postal-history-section">
              <div className="postal-section-title">
                <PackageIcon />
                <div>
                  <span className="form-eyebrow">Audit trail</span>
                  <h3>Tracking events</h3>
                </div>
              </div>
              <TrackingTimeline
                history={detail.history.map((event) => ({
                  ...event,
                  actorName: event.actor?.fullName ?? null,
                }))}
              />
            </section>

            <section className="operator-status-panel" aria-labelledby="operator-status-title">
              <header>
                <span className="form-eyebrow">Item action</span>
                <h3 id="operator-status-title">Update status</h3>
              </header>
              {item.allowedTransitions.length === 0 ? (
                <p className="operator-no-actions">
                  No status actions are available for this item at your post office.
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
                    {item.allowedTransitions.map((status) => (
                      <option key={status} value={status}>{statusLabel(status)}</option>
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
                  {actionError && <Feedback tone="error">{actionError}</Feedback>}
                  {message && <Feedback tone="success">{message}</Feedback>}
                  <Button type="submit" loading={updating}>Update item status</Button>
                </form>
              )}
            </section>
          </>
        )}
      </section>
    </div>
  );
}
