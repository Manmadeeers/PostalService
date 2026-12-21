import { ApiError, getErrorMessage } from "../lib/api";

const FIELD_LABELS: Record<string, string> = {
  transportType: "Transport type",
  originCity: "Departure city",
  departureDay: "Departure day",
  departureTime: "Departure time",
  destinationCity: "Arrival city",
  arrivalDay: "Arrival day",
  arrivalTime: "Arrival time",
  arrivalInCurrentMonth: "Arrival in current month",
  distanceKm: "Distance, km",
  maxWeightGrams: "Maximum weight, kg",
};

export function getScheduleUploadErrorMessage(
  error: unknown,
  t: (message: string, values?: Record<string, string | number>) => string,
): string {
  const message = t(getErrorMessage(error));
  if (
    !(error instanceof ApiError) ||
    error.code !== "INVALID_SCHEDULE_ROWS" ||
    !Array.isArray(error.details)
  ) {
    return message;
  }

  const rowMessages = error.details.flatMap((issue) => {
    if (
      !issue ||
      typeof issue.row !== "number" ||
      !issue.fields ||
      typeof issue.fields !== "object"
    ) {
      return [];
    }
    const fields = Object.keys(issue.fields)
      .filter((key) => Object.hasOwn(FIELD_LABELS, key))
      .map((key) => t(FIELD_LABELS[key]));
    return [
      fields.length
        ? t("Check {fields} in row {row}.", {
            fields: fields.join(", "),
            row: issue.row,
          })
        : t("Check the values in row {row}.", { row: issue.row }),
    ];
  });
  return [message, ...rowMessages].join(" ");
}
