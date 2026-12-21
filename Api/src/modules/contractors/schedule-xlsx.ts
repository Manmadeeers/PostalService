import ExcelJS from 'exceljs';
import { AppError } from '../../lib/app-error.js';
import { scheduleRowSchema } from './contractor.schemas.js';
import type { ScheduleRow } from '../../database/schemas/contractor.schema.js';

export interface ScheduleRouteCity {
  city: string;
  direction: 'departure' | 'arrival';
}

const COLUMNS = [
  { header: 'Тип транспорта', key: 'transportType', width: 20 },
  { header: 'Город отправления', key: 'originCity', width: 22 },
  { header: 'День отправления', key: 'departureDay', width: 18 },
  { header: 'Время отправления', key: 'departureTime', width: 18 },
  { header: 'Город прибытия', key: 'destinationCity', width: 22 },
  { header: 'День прибытия', key: 'arrivalDay', width: 18 },
  { header: 'Время прибытия', key: 'arrivalTime', width: 18 },
  {
    header: 'Прибытие в текущем месяце',
    key: 'arrivalInCurrentMonth',
    width: 31,
  },
  { header: 'Расстояние, км', key: 'distanceKm', width: 18 },
  { header: 'Максимальный вес, кг', key: 'maxWeightKg', width: 24 },
] as const;

const HEADER_ALIASES: Record<string, string> = {
  'тип транспорта': 'transportType',
  'transport type': 'transportType',
  'город отправления': 'originCity',
  'origin city': 'originCity',
  'день отправления': 'departureDay',
  'departure day': 'departureDay',
  'время отправления': 'departureTime',
  'departure time': 'departureTime',
  'город прибытия': 'destinationCity',
  'destination city': 'destinationCity',
  'день прибытия': 'arrivalDay',
  'arrival day': 'arrivalDay',
  'время прибытия': 'arrivalTime',
  'arrival time': 'arrivalTime',
  'прибытие в текущем месяце': 'arrivalInCurrentMonth',
  'arrival in current month': 'arrivalInCurrentMonth',
  расстояние: 'distanceKm',
  'расстояние, км': 'distanceKm',
  'distance km': 'distanceKm',
  'максимальный вес': 'maxWeightKg',
  'максимальный вес, кг': 'maxWeightKg',
  'max weight kg': 'maxWeightKg',
};

export async function createScheduleTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Расписание');
  worksheet.columns = [...COLUMNS];
  worksheet.addRow({
    transportType: 'Поезд',
    originCity: 'Минск',
    departureDay: 14,
    departureTime: '13:00',
    destinationCity: 'Лондон',
    arrivalDay: 17,
    arrivalTime: '17:00',
    arrivalInCurrentMonth: 'Да',
    distanceKm: 1000,
    maxWeightKg: 200,
  });
  worksheet.getRow(1).font = { bold: true };
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  const arrivalMonthColumn =
    COLUMNS.findIndex((column) => column.key === 'arrivalInCurrentMonth') + 1;
  for (let row = 2; row <= 1001; row += 1) {
    worksheet.getCell(row, arrivalMonthColumn).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Да,Нет"'],
    };
  }
  const value = await workbook.xlsx.writeBuffer();
  return Buffer.from(value);
}

export async function parseScheduleWorkbook(
  buffer: Buffer,
  validateRouteCities?: (cities: ScheduleRouteCity[]) => Promise<void>,
): Promise<ScheduleRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new AppError(
      422,
      'The schedule is not a valid .xlsx file',
      'INVALID_SCHEDULE_FILE',
    );
  }
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new AppError(422, 'The schedule workbook is empty', 'EMPTY_SCHEDULE');
  }

  const headers = new Map<number, string>();
  worksheet.getRow(1).eachCell((cell, column) => {
    const normalized = String(cell.text).trim().toLocaleLowerCase();
    const key = HEADER_ALIASES[normalized];
    if (key) headers.set(column, key);
  });
  const required = COLUMNS.map((column) => column.key);
  const found = new Set(headers.values());
  const missing = required.filter((key) => !found.has(key));
  if (missing.length > 0) {
    throw new AppError(
      422,
      'The schedule has missing required columns',
      'INVALID_SCHEDULE_COLUMNS',
      { missing },
    );
  }

  const rows: ScheduleRow[] = [];
  const routeCities: ScheduleRouteCity[] = [];
  const issues: Array<{ row: number; fields: unknown }> = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!row.hasValues) continue;
    const values: Record<string, unknown> = {};
    for (const [column, key] of headers)
      values[key] = cellValue(row.getCell(column).value);
    const originCity = scheduleRowSchema.shape.originCity.safeParse(
      values.originCity,
    );
    const destinationCity = scheduleRowSchema.shape.destinationCity.safeParse(
      values.destinationCity,
    );
    if (originCity.success) {
      routeCities.push({ city: originCity.data, direction: 'departure' });
    }
    if (destinationCity.success) {
      routeCities.push({ city: destinationCity.data, direction: 'arrival' });
    }
    values.departureTime = scheduleTime(values.departureTime);
    values.arrivalTime = scheduleTime(values.arrivalTime);
    values.arrivalInCurrentMonth = scheduleBoolean(
      values.arrivalInCurrentMonth,
    );
    values.distanceKm = numericValue(values.distanceKm);
    values.maxWeightGrams = numericValue(values.maxWeightKg) * 1000;
    delete values.maxWeightKg;
    const result = scheduleRowSchema.safeParse(values);
    if (!result.success) {
      issues.push({
        row: rowNumber,
        fields: result.error.flatten().fieldErrors,
      });
    } else {
      rows.push(result.data);
    }
  }
  if (routeCities.length > 0) {
    await validateRouteCities?.(routeCities);
  }
  if (issues.length > 0) {
    throw new AppError(
      422,
      'The schedule contains invalid rows',
      'INVALID_SCHEDULE_ROWS',
      issues,
    );
  }
  if (rows.length === 0) {
    throw new AppError(
      422,
      'The schedule must contain at least one flight',
      'EMPTY_SCHEDULE',
    );
  }
  return rows;
}

export function routesFromSchedule(rows: ScheduleRow[]) {
  return [
    ...new Map(
      rows.map(({ originCity, destinationCity }) => [
        JSON.stringify([
          originCity.trim().toLocaleLowerCase(),
          destinationCity.trim().toLocaleLowerCase(),
        ]),
        { originCity, destinationCity },
      ]),
    ).values(),
  ];
}

function cellValue(value: ExcelJS.CellValue): unknown {
  if (value instanceof Date) {
    return `${String(value.getUTCHours()).padStart(2, '0')}:${String(value.getUTCMinutes()).padStart(2, '0')}`;
  }
  if (value && typeof value === 'object') {
    if ('result' in value) return value.result;
    if ('text' in value) return value.text;
  }
  return value;
}

function scheduleTime(value: unknown): unknown {
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.round(value * 24 * 60) % (24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (match) {
      return `${match[1]!.padStart(2, '0')}:${match[2]}`;
    }
  }
  return value;
}

function numericValue(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().replace(',', '.');
    const match = normalized.match(/^-?\d+(?:\.\d+)?/);
    if (match) return Number(match[0]);
  }
  return Number.NaN;
}

function scheduleBoolean(value: unknown): unknown {
  if (typeof value === 'boolean') return value;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === 'string') {
    const normalized = value.trim().toLocaleLowerCase();
    if (['да', 'yes', 'true', '1'].includes(normalized)) return true;
    if (['нет', 'no', 'false', '0'].includes(normalized)) return false;
  }
  return value;
}
