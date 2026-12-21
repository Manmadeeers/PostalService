import { useEffect, useRef } from "react";
import { Button } from "../components/Button";
import { useI18n } from "../i18n/I18nContext";
import { formatDateTime, type PostalItemQuote } from "./types";

export function PostalItemConfirmationDialog({
  quote,
  submitting,
  onConfirm,
  onDiscard,
}: {
  quote: PostalItemQuote;
  submitting: boolean;
  onConfirm(): void;
  onDiscard(): void;
}) {
  const { language, t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="postal-dialog postal-confirmation-dialog"
      aria-labelledby="postal-confirmation-title"
      aria-describedby="postal-confirmation-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting) onDiscard();
      }}
    >
      <header className="postal-dialog-header">
        <h2 id="postal-confirmation-title">
          {t("Confirm postal item creation")}
        </h2>
      </header>
      <p id="postal-confirmation-description">
        {t(
          "A suitable contractor route has been found. Review the shipping details before proceeding.",
        )}
      </p>
      <dl className="postal-confirmation-quote">
        <div>
          <dt>{t("Estimated delivery")}</dt>
          <dd>{formatDateTime(quote.estimatedDeliveryAt, language)}</dd>
        </div>
        <div>
          <dt>{t("Total shipping cost")}</dt>
          <dd>{quote.shippingCost}</dd>
        </div>
      </dl>
      <div className="postal-confirmation-actions">
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onDiscard}
        >
          {t("Discard")}
        </Button>
        <Button type="button" loading={submitting} onClick={onConfirm}>
          {t("Proceed")}
        </Button>
      </div>
    </dialog>
  );
}
