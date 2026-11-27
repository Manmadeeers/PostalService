import { statusLabel, statusTone, type PostalItemStatus } from "./types";

export function PostalItemStatusBadge({
  status,
}: {
  status: PostalItemStatus;
}) {
  return (
    <span className={`postal-status postal-status-${statusTone(status.code)}`}>
      {status.name || statusLabel(status.code)}
    </span>
  );
}
