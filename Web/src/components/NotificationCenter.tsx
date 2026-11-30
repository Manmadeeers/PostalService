import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import type { NotificationItem } from "../contractor/types";
import { useI18n } from "../i18n/I18nContext";
import { getErrorMessage } from "../lib/api";
import { BellIcon } from "./Icons";
import { notificationText } from "./notificationText";

export function NotificationCenter() {
  const { authRequest } = useAuth();
  const { language, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await authRequest<{ notifications: NotificationItem[] }>(
        "/notifications?unreadOnly=true&limit=10",
      );
      setItems(result.notifications);
      setError("");
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    }
  }, [authRequest, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    try {
      await authRequest(`/notifications/${id}/read`, { method: "POST" });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    }
  };

  return (
    <div className="notification-center">
      <button
        type="button"
        className="notification-trigger"
        aria-label={t("Notifications")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <BellIcon />
        {items.length > 0 && <span>{Math.min(items.length, 9)}</span>}
      </button>
      {open && (
        <section className="notification-popover">
          <header>
            <div>
              <span className="form-eyebrow">{t("Updates")}</span>
              <strong>{t("Notifications")}</strong>
            </div>
            <button type="button" onClick={() => void load()}>
              {t("Refresh")}
            </button>
          </header>
          {error && <p className="notification-error">{error}</p>}
          {!error && items.length === 0 && (
            <p className="notification-empty">{t("You are all caught up.")}</p>
          )}
          <div className="notification-list">
            {items.map((item) => {
              const text = notificationText(item, t);
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => void markRead(item.id)}
                >
                  <strong>{text.title}</strong>
                  <span>{text.message}</span>
                  <time>
                    {new Intl.DateTimeFormat(
                      language === "ru" ? "ru-RU" : "en-GB",
                      { dateStyle: "medium", timeStyle: "short" },
                    ).format(new Date(item.createdAt))}
                  </time>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
