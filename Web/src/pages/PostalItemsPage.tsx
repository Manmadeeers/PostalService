import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { Feedback } from "../components/Feedback";
import { PackageIcon } from "../components/Icons";
import { PortalHeader } from "../components/PortalHeader";
import { CreatePostalItemForm } from "../postal-items/CreatePostalItemForm";
import { PostalItemList } from "../postal-items/PostalItemList";
import {
  formatDateTime,
  type PostalItemDetail,
} from "../postal-items/types";
import { useI18n } from "../i18n/I18nContext";

type View = "items" | "create";

export function PostalItemsPage() {
  const { language, t } = useI18n();
  const { user, authRequest } = useAuth();
  const [view, setView] = useState<View>("items");
  const [reloadKey, setReloadKey] = useState(0);
  const [message, setMessage] = useState("");

  const created = (detail: PostalItemDetail) => {
    const assignment = detail.item.carrierAssignment;
    setMessage(
      assignment
        ? t(
            "Postal item {trackingNumber} was created. Carrier: {contractor}, flight {flightNumber}. Shipping cost: {shippingCost}. Estimated delivery: {estimatedDelivery}.",
            {
              trackingNumber: detail.item.trackingNumber,
              contractor: assignment.organizationName ?? t("Contractor"),
              flightNumber: assignment.flightNumber,
              shippingCost: assignment.shippingCost,
              estimatedDelivery: formatDateTime(
                assignment.estimatedDeliveryAt,
                language,
              ),
            },
          )
        : t("Postal item {trackingNumber} was created.", {
            trackingNumber: detail.item.trackingNumber,
          }),
    );
    setReloadKey((value) => value + 1);
    setView("items");
  };

  return (
    <main className="postal-page">
      <PortalHeader links={[{ label: "My account", to: "/account" }]} />
      <div className="postal-content">
        <section className="postal-hero">
          <div>
            <span className="eyebrow">{t("Postal items")}</span>
            <h1>{t("Client workspace")}</h1>
            <p>{t("Create postal items and review items linked to your account.")}</p>
          </div>
          <span className="postal-hero-icon" aria-hidden="true">
            <PackageIcon />
          </span>
        </section>

        <nav className="postal-view-tabs" aria-label={t("Postal item views")}>
          <button
            type="button"
            className={view === "items" ? "active" : ""}
            aria-pressed={view === "items"}
            onClick={() => setView("items")}
          >
            {t("My items")}
          </button>
          <button
            type="button"
            className={view === "create" ? "active" : ""}
            aria-pressed={view === "create"}
            onClick={() => {
              setMessage("");
              setView("create");
            }}
          >
            {t("Create item")}
          </button>
        </nav>

        {message && view === "items" && (
          <Feedback tone="success">{message}</Feedback>
        )}

        {view === "items" ? (
          <PostalItemList request={authRequest} reloadKey={reloadKey} />
        ) : (
          <CreatePostalItemForm
            request={authRequest}
            senderReady={Boolean(user?.fullName)}
            onCreated={created}
          />
        )}
      </div>
    </main>
  );
}
