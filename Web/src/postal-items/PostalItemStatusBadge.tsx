import { statusLabel, statusTone, type PostalItemStatus } from "./types";
import { useI18n } from "../i18n/I18nContext";

export function PostalItemStatusBadge({
  status,
}: {
  status: PostalItemStatus;
}) {
  const { t } = useI18n();
  return (
    <span className={`postal-status postal-status-${statusTone(status.code)}`}>
      {t(status.name || statusLabel(status.code))}
    </span>
  );
}
