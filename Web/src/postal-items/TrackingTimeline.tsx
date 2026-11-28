import { ClockIcon } from "../components/Icons";
import { PostalItemStatusBadge } from "./PostalItemStatusBadge";
import { formatDateTime, type PostalItemStatus } from "./types";
import { useI18n } from "../i18n/I18nContext";

interface TimelineEvent {
  id: string;
  status: PostalItemStatus;
  office: { postIndex: string; address?: string | null } | null;
  actorName?: string | null;
  comment?: string | null;
  createdAt: string;
}

export function TrackingTimeline({ history }: { history: TimelineEvent[] }) {
  const { language, t } = useI18n();
  return (
    <ol className="postal-timeline" aria-label={t("Tracking history")}>
      {history.map((event, index) => (
        <li className="postal-timeline-event" key={event.id}>
          <span className="postal-timeline-marker" aria-hidden="true">
            <ClockIcon />
          </span>
          <div className="postal-timeline-content">
            <div className="postal-timeline-heading">
              <PostalItemStatusBadge status={event.status} />
              <time dateTime={event.createdAt}>
                {formatDateTime(event.createdAt, language)}
              </time>
            </div>
            <p>
              {event.office
                ? `${event.office.postIndex}${event.office.address ? ` — ${event.office.address}` : ""}`
                : t("Office not specified")}
            </p>
            {event.actorName && <p>{t("Updated by {name}", { name: event.actorName })}</p>}
            {event.comment && <p>{event.comment}</p>}
          </div>
          {index < history.length - 1 && (
            <span className="postal-timeline-line" aria-hidden="true" />
          )}
        </li>
      ))}
    </ol>
  );
}
