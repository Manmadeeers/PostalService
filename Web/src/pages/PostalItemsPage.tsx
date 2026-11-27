import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { Feedback } from "../components/Feedback";
import { PackageIcon } from "../components/Icons";
import { PortalHeader } from "../components/PortalHeader";
import { CreatePostalItemForm } from "../postal-items/CreatePostalItemForm";
import { PostalItemList } from "../postal-items/PostalItemList";
import type { PostalItemDetail } from "../postal-items/types";

type View = "items" | "create";

export function PostalItemsPage() {
  const { user, authRequest } = useAuth();
  const [view, setView] = useState<View>("items");
  const [reloadKey, setReloadKey] = useState(0);
  const [message, setMessage] = useState("");

  const created = (detail: PostalItemDetail) => {
    setMessage(`Postal item ${detail.item.trackingNumber} was created.`);
    setReloadKey((value) => value + 1);
    setView("items");
  };

  return (
    <main className="postal-page">
      <PortalHeader links={[{ label: "My account", to: "/account" }]} />
      <div className="postal-content">
        <section className="postal-hero">
          <div>
            <span className="eyebrow">Postal items</span>
            <h1>Client workspace</h1>
            <p>Create postal items and review items linked to your account.</p>
          </div>
          <span className="postal-hero-icon" aria-hidden="true">
            <PackageIcon />
          </span>
        </section>

        <nav className="postal-view-tabs" aria-label="Postal item views">
          <button
            type="button"
            className={view === "items" ? "active" : ""}
            aria-pressed={view === "items"}
            onClick={() => setView("items")}
          >
            My items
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
            Create item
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
