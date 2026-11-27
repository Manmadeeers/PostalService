import { useEffect } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { BuildingIcon, PackageIcon, UserIcon } from "../components/Icons";
import { PostalItemStatusBadge } from "./PostalItemStatusBadge";
import { TrackingTimeline } from "./TrackingTimeline";
import {
  formatDateTime,
  formatWeight,
  paymentMethodLabel,
  type PostalItemDetail,
} from "./types";

export function PostalItemDetailDialog({
  open,
  detail,
  loading,
  error,
  cancelling,
  onClose,
  onCancel,
}: {
  open: boolean;
  detail: PostalItemDetail | null;
  loading: boolean;
  error: string;
  cancelling: boolean;
  onClose(): void;
  onCancel(): void;
}) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose, open]);

  if (!open) return null;

  const item = detail?.item;
  const canCancel = item?.scope === "sent" && item.status.code === "created";

  return (
    <div
      className="postal-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="postal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="postal-detail-title"
      >
        <header className="postal-dialog-header">
          <div>
            <span className="form-eyebrow">Postal item</span>
            <h2 id="postal-detail-title">
              {item?.trackingNumber ?? "Item details"}
            </h2>
          </div>
          <Button variant="secondary" onClick={onClose}>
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
                <span>
                  {item.scope === "sent" ? "Sent item" : "Received item"}
                </span>
              </div>
              <dl>
                <div>
                  <dt>Weight</dt>
                  <dd>{formatWeight(item.weightGrams)}</dd>
                </div>
                <div>
                  <dt>Declared value</dt>
                  <dd>{item.declaredValue}</dd>
                </div>
                <div>
                  <dt>Payment</dt>
                  <dd>{paymentMethodLabel(item.paymentMethod)}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>{formatDateTime(item.createdAt)}</dd>
                </div>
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
                  <p>{item.recipient.address}</p>
                </div>
              </article>
            </div>

            <article className="postal-route-card">
              <span className="postal-detail-icon"><BuildingIcon /></span>
              <div className="postal-route-points">
                <div>
                  <span>Origin</span>
                  <strong>{item.originOffice.postIndex}</strong>
                  <p>{item.originOffice.address}</p>
                </div>
                <div>
                  <span>Current office</span>
                  <strong>{item.currentOffice.postIndex}</strong>
                  <p>{item.currentOffice.address}</p>
                </div>
                <div>
                  <span>Destination</span>
                  <strong>{item.destinationOffice.postIndex}</strong>
                  <p>{item.destinationOffice.address}</p>
                </div>
              </div>
            </article>

            <section className="postal-history-section">
              <div className="postal-section-title">
                <PackageIcon />
                <div>
                  <span className="form-eyebrow">History</span>
                  <h3>Tracking events</h3>
                </div>
              </div>
              <TrackingTimeline history={detail.history} />
            </section>

            {canCancel && (
              <div className="postal-cancel-row">
                <p>Cancellation is available while the item is still in the created state.</p>
                <Button variant="danger" loading={cancelling} onClick={onCancel}>
                  Cancel postal item
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
