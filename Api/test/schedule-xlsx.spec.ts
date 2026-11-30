import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { scheduleDates } from '../src/modules/contractors/schedule-dates.js';
import { calculateReward } from '../src/modules/contractors/assignment.service.js';
import {
  createScheduleTemplate,
  parseScheduleWorkbook,
} from '../src/modules/contractors/schedule-xlsx.js';

describe('contractor schedule XLSX', () => {
  it('uses the explicit current-month value for arrival dates', async () => {
    const rows = await parseScheduleWorkbook(await createScheduleTemplate());

    expect(rows).toHaveLength(1);
    expect(rows[0]?.arrivalInCurrentMonth).toBe(true);
    expect(scheduleDates(rows[0]!, 2027, 0)?.arrivalAt.toISOString()).toBe(
      '2027-01-17T17:00:00.000Z',
    );
  });

  it('moves arrival to the next month when the XLSX value is No', async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await createScheduleTemplate()) as unknown as ExcelJS.Buffer,
    );
    workbook.worksheets[0]!.getCell(2, 8).value = 'Нет';
    const value = await workbook.xlsx.writeBuffer();

    const rows = await parseScheduleWorkbook(Buffer.from(value));

    expect(rows[0]?.arrivalInCurrentMonth).toBe(false);
    expect(scheduleDates(rows[0]!, 2027, 0)?.arrivalAt.toISOString()).toBe(
      '2027-02-17T17:00:00.000Z',
    );
  });

  it('skips a recurring date that does not exist in a short month', () => {
    expect(
      scheduleDates(
        {
          departureDay: 31,
          departureTime: '10:00',
          arrivalDay: 31,
          arrivalTime: '12:00',
          arrivalInCurrentMonth: true,
        },
        2027,
        1,
      ),
    ).toBeNull();
  });

  it('prorates partial hundreds of kilometres and rounds to cents', () => {
    expect(calculateReward(1_250, 150, '2.00', '3.00')).toBe('7.00');
  });
});
