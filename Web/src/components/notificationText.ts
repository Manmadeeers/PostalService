import type { NotificationItem } from "../contractor/types";

type TranslationValues = Record<string, string | number>;
type Translate = (message: string, values?: TranslationValues) => string;

export function notificationText(item: NotificationItem, t: Translate) {
  const fallback = () => ({ title: t(item.title), message: t(item.message) });

  switch (item.type) {
    case "contractor_application_submitted": {
      const organizationName =
        payloadString(item, "organizationName") ??
        match(item.message, /^(.*) submitted an application$/)?.[1];
      return {
        title: t("New contractor application"),
        message: organizationName
          ? t("{organizationName} submitted an application", {
              organizationName,
            })
          : t(item.message),
      };
    }
    case "contractor_application_approved":
      return {
        title: t("Application approved"),
        message: t("Your contractor account is ready"),
      };
    case "tariff_change_requested": {
      const organizationName =
        payloadString(item, "organizationName") ??
        match(item.message, /^(.*) proposed new tariffs$/)?.[1];
      return {
        title: t("Tariff change requested"),
        message: organizationName
          ? t("{organizationName} proposed new tariffs", { organizationName })
          : t(item.message),
      };
    }
    case "tariff_change_approved":
    case "tariff_change_rejected": {
      const status =
        item.type === "tariff_change_approved" ? "approved" : "rejected";
      const defaultMessage = `Your tariff change was ${status}`;
      const storedComment = payloadString(item, "reviewComment");
      const legacyComment =
        item.message === defaultMessage ? undefined : item.message;
      return {
        title: t(`Tariff change ${status}`),
        message: storedComment ?? legacyComment ?? t(defaultMessage),
      };
    }
    case "delivery_dates_changed": {
      const trackingNumber =
        payloadString(item, "trackingNumber") ??
        match(
          item.message,
          /^Postal item (.+) was moved to another flight$/,
        )?.[1] ??
        match(item.message, /^The schedule changed for (.+)$/)?.[1];
      const reassigned =
        payloadString(item, "changeKind") === "flight_reassigned" ||
        item.message.includes("was moved to another flight");
      if (!trackingNumber) return fallback();
      return reassigned
        ? {
            title: t("Delivery date changed"),
            message: t(
              "Postal item {trackingNumber} was moved to another trip",
              { trackingNumber },
            ),
          }
        : {
            title: t("Delivery schedule changed"),
            message: t(
              "The schedule changed for postal item {trackingNumber}",
              { trackingNumber },
            ),
          };
    }
    case "flight_changed":
      return adminTripText(item, t, "changed");
    case "flight_cancelled":
      return adminTripText(item, t, "cancelled");
    case "schedule_replaced": {
      const organizationName =
        payloadString(item, "organizationName") ??
        match(item.message, /^(.*) uploaded a new schedule$/)?.[1];
      return {
        title: t("Schedule replaced"),
        message: organizationName
          ? t("{organizationName} uploaded a new schedule", {
              organizationName,
            })
          : t(item.message),
      };
    }
    case "carrier_assignment_unavailable": {
      const trackingNumber =
        payloadString(item, "trackingNumber") ??
        match(
          item.message,
          /^No replacement flight is currently available for (.+)$/,
        )?.[1];
      return {
        title: t("Carrier assignment unavailable"),
        message: trackingNumber
          ? t(
              "No replacement trip is currently available for {trackingNumber}",
              { trackingNumber },
            )
          : t(item.message),
      };
    }
    case "postal_item_assigned":
    case "postal_item_reassigned": {
      const trackingNumber =
        payloadString(item, "trackingNumber") ??
        match(item.message, /^Postal item (.+) was assigned to flight$/)?.[1];
      return {
        title: t(
          item.type === "postal_item_reassigned"
            ? "Postal item reassigned"
            : "Postal item assigned",
        ),
        message: trackingNumber
          ? t("Postal item {trackingNumber} was assigned to a trip", {
              trackingNumber,
            })
          : t(item.message),
      };
    }
    case "postal_item_accepted_by_carrier": {
      const legacyValues = match(
        item.message,
        /^Postal item (.+) was handed over for flight (.+)$/,
      );
      const trackingNumber =
        payloadString(item, "trackingNumber") ?? legacyValues?.[1];
      const flightNumber =
        payloadString(item, "flightNumber") ?? legacyValues?.[2];
      return {
        title: t("Postal item handed over"),
        message:
          trackingNumber && flightNumber
            ? t(
                "Postal item {trackingNumber} was handed over for trip {flightNumber}",
                { trackingNumber, flightNumber },
              )
            : t(item.message),
      };
    }
    case "postal_item_removed_from_flight": {
      const trackingNumber = payloadString(item, "trackingNumber");
      return {
        title: t("Postal item removed from trip"),
        message: trackingNumber
          ? t(
              "Postal item {trackingNumber} is no longer assigned to its previous trip",
              { trackingNumber },
            )
          : t(item.message),
      };
    }
    case "postal_item_in_transit": {
      const trackingNumber = payloadString(item, "trackingNumber");
      return {
        title: t("Postal item is in transit"),
        message: trackingNumber
          ? t("Postal item {trackingNumber} departed on its assigned trip", {
              trackingNumber,
            })
          : t(item.message),
      };
    }
    case "postal_item_delivered_by_carrier": {
      const trackingNumber = payloadString(item, "trackingNumber");
      return {
        title: t("Postal item arrived"),
        message: trackingNumber
          ? t(
              "Postal item {trackingNumber} arrived at its destination office",
              { trackingNumber },
            )
          : t(item.message),
      };
    }
    default:
      return fallback();
  }
}

function adminTripText(
  item: NotificationItem,
  t: Translate,
  action: "changed" | "cancelled",
) {
  const legacyValues = match(
    item.message,
    action === "changed"
      ? /^(.+) changed flight (.+)$/
      : /^(.+) cancelled flight (.+)$/,
  );
  const organizationName =
    payloadString(item, "organizationName") ?? legacyValues?.[1];
  const flightNumber = payloadString(item, "flightNumber") ?? legacyValues?.[2];
  return {
    title: t(action === "changed" ? "Trip changed" : "Trip cancelled"),
    message:
      organizationName && flightNumber
        ? t(`{organizationName} ${action} trip {flightNumber}`, {
            organizationName,
            flightNumber,
          })
        : t(item.message),
  };
}

function payloadString(item: NotificationItem, key: string) {
  const value = item.payload[key];
  return typeof value === "string" && value ? value : undefined;
}

function match(message: string, pattern: RegExp) {
  return message.match(pattern) ?? undefined;
}
