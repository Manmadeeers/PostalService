import { useEffect } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { BuildingIcon, PackageIcon, UserIcon } from "../components/Icons";
import { PostalItemStatusBadge } from "./PostalItemStatusBadge";
import { TrackingTimeline } from "./TrackingTimeline";
import {
  carrierStatusLabel,
  formatDateTime,
  formatWeight,
  paymentMethodLabel,
  type PostalItemDetail,
} from "./types";
import { useI18n } from "../i18n/I18nContext";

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
  const { language, t } = useI18n();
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
            <span className="form-eyebrow">{t("Postal item")}</span>
            <h2 id="postal-detail-title">
              {item?.trackingNumber ?? t("Item details")}
            </h2>
          </div>
          <Button variant="secondary" onClick={onClose}>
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
                  {t(item.scope === "sent" ? "Sent item" : "Received item")}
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
                  <p>{item.recipient.address}</p>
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
                <span className="form-eyebrow">{t("Carrier assignment")}</span>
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
                    <dt>{t("Shipping cost")}</dt>
                    <dd>{item.carrierAssignment.shippingCost}</dd>
                  </div>
                  <div>
                    <dt>{t("Carrier status")}</dt>
                    <dd>
                      {t(carrierStatusLabel(item.carrierAssignment.status))}
                    </dd>
                  </div>
                </dl>
              </article>
            )}

            <section className="postal-history-section">
              <div className="postal-section-title">
                <PackageIcon />
                <div>
                  <span className="form-eyebrow">{t("History")}</span>
                  <h3>{t("Tracking events")}</h3>
                </div>
              </div>
              <TrackingTimeline history={detail.history} />
            </section>

            {canCancel && (
              <div className="postal-cancel-row">
                <p>
                  {t(
                    "Cancellation is available while the item is still in the created state.",
                  )}
                </p>
                <Button
                  variant="danger"
                  loading={cancelling}
                  onClick={onCancel}
                >
                  {t("Cancel postal item")}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
