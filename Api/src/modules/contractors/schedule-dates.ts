import type { ScheduleRow } from '../../database/schemas/contractor.schema.js';

type ScheduleDateFields = Pick<
  ScheduleRow,
  | 'departureDay'
  | 'departureTime'
  | 'arrivalDay'
  | 'arrivalTime'
  | 'arrivalInCurrentMonth'
>;

export function scheduleDates(
  row: ScheduleDateFields,
  year: number,
  departureMonth: number,
) {
  const departureAt = dateFor(
    year,
    departureMonth,
    row.departureDay,
    row.departureTime,
  );
  if (!departureAt) return null;
  const arrivalAt = dateFor(
    year,
    row.arrivalInCurrentMonth ? departureMonth : departureMonth + 1,
    row.arrivalDay,
    row.arrivalTime,
  );
  return arrivalAt && arrivalAt > departureAt
    ? { departureAt, arrivalAt }
    : null;
}

function dateFor(year: number, month: number, day: number, time: string) {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month, day, hours, minutes));
  return date.getUTCMonth() === ((month % 12) + 12) % 12 &&
    date.getUTCDate() === day
    ? date
    : null;
}
