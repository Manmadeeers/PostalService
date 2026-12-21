import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { scheduleDates } from '../src/modules/contractors/schedule-dates.js';
import { calculateReward } from '../src/modules/contractors/assignment.service.js';
import {
  createContractorApplicationSchema,
  tariffChangeSchema,
} from '../src/modules/contractors/contractor.schemas.js';
import {
  createScheduleTemplate,
  parseScheduleWorkbook,
  routesFromSchedule,
} from '../src/modules/contractors/schedule-xlsx.js';

describe('contractor schedule XLSX', () => {
  it('derives distinct directional routes from the uploaded trips', async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await createScheduleTemplate()) as unknown as ExcelJS.Buffer,
    );
    const sheet = workbook.worksheets[0]!;
    sheet.addRow([
      'Поезд',
      ' минск ',
      20,
      '13:00',
      'лондон',
      23,
      '17:00',
      'Да',
      1000,
      200,
    ]);
    sheet.addRow([
      'Поезд',
      'Лондон',
      24,
      '13:00',
      'Минск',
      27,
      '17:00',
      'Да',
      1000,
      200,
    ]);

    const rows = await parseScheduleWorkbook(
      Buffer.from(await workbook.xlsx.writeBuffer()),
    );
    expect(rows).toHaveLength(3);
    expect(routesFromSchedule(rows)).toEqual([
      { originCity: 'минск', destinationCity: 'лондон' },
      { originCity: 'Лондон', destinationCity: 'Минск' },
    ]);
  });

  it('requires no manual route fields when parsing a contractor application', () => {
    const input = {
      organizationName: 'Carrier',
      registrationNumber: 'REG-1',
      contactPerson: 'Carrier Contact',
      email: 'carrier@example.com',
      phone: '+375290001234',
      password: 'a long password',
      pricePerKg: '2.50',
      pricePer100Km: '5.00',
    };
    const application = createContractorApplicationSchema.parse(input);
    expect(
      createContractorApplicationSchema.parse({
        ...input,
        routes: JSON.stringify([{ originCity: 'A', destinationCity: 'B' }]),
      }),
    ).toEqual(application);
  });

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

describe('contractor tariffs', () => {
  it('accepts zero for distance and charges only for weight', () => {
    const distanceTariff =
      createContractorApplicationSchema.shape.pricePer100Km;
    expect(distanceTariff.parse('0')).toBe(0);
    expect(
      tariffChangeSchema.parse({ pricePerKg: 2, pricePer100Km: 0 }),
    ).toEqual({
      pricePerKg: 2,
      pricePer100Km: 0,
    });
    expect(calculateReward(1_250, 150, '2.00', '0.00')).toBe('2.50');
  });

  it('rejects invalid distance tariffs and zero weight tariffs', () => {
    for (const pricePer100Km of [-1, '', '   ', null, false, undefined]) {
      expect(
        tariffChangeSchema.safeParse({ pricePerKg: 2, pricePer100Km }).success,
      ).toBe(false);
    }
    expect(
      tariffChangeSchema.safeParse({ pricePerKg: 0, pricePer100Km: 0 }).success,
    ).toBe(false);
  });
});
