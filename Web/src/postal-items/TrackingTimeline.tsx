import { ClockIcon } from "../components/Icons";
import { PostalItemStatusBadge } from "./PostalItemStatusBadge";
import { formatDateTime, type PostalItemStatus } from "./types";

interface TimelineEvent {
  id: string;
  status: PostalItemStatus;
  office: { postIndex: string; address?: string | null } | null;
  actorName?: string | null;
  comment?: string | null;
  createdAt: string;
}

export function TrackingTimeline({ history }: { history: TimelineEvent[] }) {
  return (
    <ol className="postal-timeline" aria-label="Tracking history">
      {history.map((event, index) => (
        <li className="postal-timeline-event" key={event.id}>
          <span className="postal-timeline-marker" aria-hidden="true">
            <ClockIcon />
          </span>
          <div className="postal-timeline-content">
            <div className="postal-timeline-heading">
              <PostalItemStatusBadge status={event.status} />
              <time dateTime={event.createdAt}>
                {formatDateTime(event.createdAt)}
              </time>
            </div>
            <p>
              {event.office
                ? `${event.office.postIndex}${event.office.address ? ` — ${event.office.address}` : ""}`
                : "Office not specified"}
            </p>
            {event.actorName && <p>Updated by {event.actorName}</p>}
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
