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

type Translate = (
  message: string,
  values?: Record<string, string | number>,
) => string;

function localizedSystemComment(comment: string, t: Translate): string {
  if (
    comment === "Postal item created by client" ||
    comment === "Postal item registered by post office operator" ||
    comment === "Cancelled by sender"
  ) {
    return t(comment);
  }

  const patterns: Array<[RegExp, string]> = [
    [
      /^Handed to contractor for flight (.+)$/,
      "Handed to contractor for flight {flightNumber}",
    ],
    [
      /^Carrier flight (.+) departed automatically$/,
      "Carrier flight {flightNumber} departed automatically",
    ],
    [
      /^Carrier flight (.+) arrived automatically$/,
      "Carrier flight {flightNumber} arrived automatically",
    ],
    [
      /^Carrier flight (.+) departed$/,
      "Carrier flight {flightNumber} departed",
    ],
    [/^Carrier flight (.+) arrived$/, "Carrier flight {flightNumber} arrived"],
  ];
  for (const [pattern, message] of patterns) {
    const match = comment.match(pattern);
    if (match?.[1]) {
      return t(message, { flightNumber: match[1] });
    }
  }

  return comment;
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
            {event.actorName && (
              <p>{t("Updated by {name}", { name: event.actorName })}</p>
            )}
            {event.comment && (
              <p>{localizedSystemComment(event.comment, t)}</p>
            )}
          </div>
          {index < history.length - 1 && (
            <span className="postal-timeline-line" aria-hidden="true" />
          )}
        </li>
      ))}
    </ol>
  );
}
