import ExcelJS from 'exceljs';
import type { DataSource } from 'typeorm';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import {
  UserSchema,
  type UserRole,
} from '../../database/schemas/user.schema.js';

interface ReportUser {
  id: string;
  fullName: string | null;
  email: string;
  role: UserRole;
  phone: string | null;
  officePostIndex: string | null;
  createdAt: Date;
}

interface ReportOffice {
  id: string;
  postIndex: string;
  address: string;
  phone: string | null;
  isWarehouse: boolean;
  operators: number;
  createdAt: Date;
}

interface AdminReport {
  generatedAt: Date;
  summary: Record<
    | 'users'
    | 'clients'
    | 'operators'
    | 'warehouseOperators'
    | 'support'
    | 'admins'
    | 'offices'
    | 'warehouses',
    number
  >;
  users: ReportUser[];
  offices: ReportOffice[];
}

interface ExportedReport {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

export class AdminReportsService {
  constructor(private readonly dataSource: DataSource) {}

  async export(format: 'csv' | 'pdf' | 'xlsx'): Promise<ExportedReport> {
    const report = await this.collect();
    const stamp = report.generatedAt
      .toISOString()
      .replaceAll(':', '-')
      .replaceAll('.', '-');

    if (format === 'csv') {
      return {
        buffer: buildCsv(report),
        contentType: 'text/csv; charset=utf-8',
        filename: `postal-service-admin-report-${stamp}.csv`,
      };
    }
    if (format === 'xlsx') {
      return {
        buffer: Buffer.from(await buildXlsx(report)),
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `postal-service-admin-report-${stamp}.xlsx`,
      };
    }
    return {
      buffer: buildPdf(report),
      contentType: 'application/pdf',
      filename: `postal-service-admin-report-${stamp}.pdf`,
    };
  }

  private async collect(): Promise<AdminReport> {
    const users = await this.dataSource
      .getRepository(UserSchema)
      .createQueryBuilder('user')
      .leftJoin('post_offices', 'office', 'office.id = user.officeId')
      .select([
        'user.id AS id',
        'user.fullName AS full_name',
        'user.email AS email',
        'user.role AS role',
        'user.phone AS phone',
        'office.postIndex AS office_post_index',
        'user.createdAt AS created_at',
      ])
      .orderBy('user.createdAt', 'DESC')
      .getRawMany<{
        id: string;
        full_name: string | null;
        email: string;
        role: UserRole;
        phone: string | null;
        office_post_index: string | null;
        created_at: Date;
      }>();

    const offices = await this.dataSource
      .getRepository(PostOfficeSchema)
      .createQueryBuilder('office')
      .leftJoin(
        'users',
        'user',
        'user.office_id = office.id AND user.role IN (:...operatorRoles)',
        { operatorRoles: ['operator', 'warehouse_operator'] },
      )
      .select([
        'office.id AS id',
        'office.postIndex AS post_index',
        'office.address AS address',
        'office.phone AS phone',
        'office.isWarehouse AS is_warehouse',
        'office.createdAt AS created_at',
        'COUNT(user.id)::int AS operators',
      ])
      .groupBy('office.id')
      .orderBy('office.postIndex', 'ASC')
      .getRawMany<{
        id: string;
        post_index: string;
        address: string;
        phone: string | null;
        is_warehouse: boolean;
        created_at: Date;
        operators: number;
      }>();

    const reportUsers: ReportUser[] = users.map((user) => ({
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      officePostIndex: user.office_post_index,
      createdAt: new Date(user.created_at),
    }));
    const reportOffices: ReportOffice[] = offices.map((office) => ({
      id: office.id,
      postIndex: office.post_index,
      address: office.address,
      phone: office.phone,
      isWarehouse: office.is_warehouse,
      operators: Number(office.operators),
      createdAt: new Date(office.created_at),
    }));

    const count = (role: UserRole) =>
      reportUsers.filter((user) => user.role === role).length;
    return {
      generatedAt: new Date(),
      summary: {
        users: reportUsers.length,
        clients: count('client'),
        operators: count('operator'),
        warehouseOperators: count('warehouse_operator'),
        support: count('support'),
        admins: count('admin'),
        offices: reportOffices.length,
        warehouses: reportOffices.filter((office) => office.isWarehouse).length,
      },
      users: reportUsers,
      offices: reportOffices,
    };
  }
}

function csv(value: unknown): string {
  const text = reportText(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function buildCsv(report: AdminReport): Buffer {
  const lines = [
    ['Postal Service administrative report'],
    ['Generated at', report.generatedAt.toISOString()],
    [],
    ['Summary'],
    ['Metric', 'Value'],
    ...Object.entries(report.summary),
    [],
    ['Users'],
    ['ID', 'Full name', 'Email', 'Role', 'Phone', 'Office', 'Created at'],
    ...report.users.map((user) => [
      user.id,
      user.fullName,
      user.email,
      user.role,
      user.phone,
      user.officePostIndex,
      user.createdAt.toISOString(),
    ]),
    [],
    ['Post offices'],
    [
      'ID',
      'Postal index',
      'Address',
      'Phone',
      'Warehouse',
      'Operators',
      'Created at',
    ],
    ...report.offices.map((office) => [
      office.id,
      office.postIndex,
      office.address,
      office.phone,
      office.isWarehouse,
      office.operators,
      office.createdAt.toISOString(),
    ]),
  ];
  return Buffer.from(
    `\ufeff${lines.map((line) => line.map(csv).join(',')).join('\n')}`,
    'utf8',
  );
}

async function buildXlsx(report: AdminReport): Promise<ExcelJS.Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Postal Service';
  workbook.created = report.generatedAt;

  const summary = workbook.addWorksheet('Summary');
  summary.addRow(['Postal Service administrative report']);
  summary.addRow(['Generated at', report.generatedAt.toISOString()]);
  summary.addRow([]);
  summary.addRow(['Metric', 'Value']);
  Object.entries(report.summary).forEach(([metric, value]) =>
    summary.addRow([metric, value]),
  );

  const users = workbook.addWorksheet('Users');
  users.addRow([
    'ID',
    'Full name',
    'Email',
    'Role',
    'Phone',
    'Office',
    'Created at',
  ]);
  report.users.forEach((user) =>
    users.addRow([
      user.id,
      user.fullName,
      user.email,
      user.role,
      user.phone,
      user.officePostIndex,
      user.createdAt,
    ]),
  );

  const offices = workbook.addWorksheet('Post offices');
  offices.addRow([
    'ID',
    'Postal index',
    'Address',
    'Phone',
    'Warehouse',
    'Operators',
    'Created at',
  ]);
  report.offices.forEach((office) =>
    offices.addRow([
      office.id,
      office.postIndex,
      office.address,
      office.phone,
      office.isWarehouse,
      office.operators,
      office.createdAt,
    ]),
  );

  for (const sheet of workbook.worksheets) {
    sheet.getRow(1).font = { bold: true, color: { argb: 'FF0F4C81' } };
    sheet.columns.forEach((column) => {
      column.width = Math.min(
        42,
        Math.max(
          12,
          ...(column.values ?? [])
            .slice(1)
            .map((value) => reportText(value).length + 2),
        ),
      );
    });
  }
  return workbook.xlsx.writeBuffer();
}

function pdfText(value: unknown): string {
  return reportText(value)
    .replace(/[^\x20-\x7E]/g, '?')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)');
}

function reportText(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean' ||
    typeof value === 'symbol'
  ) {
    return value.toString();
  }
  return JSON.stringify(value) ?? '';
}

function buildPdf(report: AdminReport): Buffer {
  const lines = [
    'POSTAL SERVICE ADMINISTRATIVE REPORT',
    `Generated: ${report.generatedAt.toISOString()}`,
    '',
    'SUMMARY',
    ...Object.entries(report.summary).map(([key, value]) => `${key}: ${value}`),
    '',
    'USERS',
    ...report.users.map(
      (user) =>
        `${user.fullName ?? 'Unnamed'} | ${user.email} | ${user.role} | ${user.officePostIndex ?? '-'}`,
    ),
    '',
    'POST OFFICES',
    ...report.offices.map(
      (office) =>
        `${office.postIndex} | ${office.address} | ${office.phone ?? '-'} | warehouse: ${office.isWarehouse ? 'yes' : 'no'} | operators: ${office.operators}`,
    ),
  ];
  const pages = Array.from(
    { length: Math.ceil(lines.length / 43) || 1 },
    (_, index) => lines.slice(index * 43, index * 43 + 43),
  );
  const objects: string[] = [
    '',
    '',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const pageIds: number[] = [];

  pages.forEach((pageLines) => {
    const pageId = objects.length;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    objects.push('');
    const stream = [
      'BT',
      '/F1 10 Tf',
      '48 792 Td',
      ...pageLines.flatMap((line) => [`(${pdfText(line)}) Tj`, '0 -17 Td']),
      'ET',
    ].join('\n');
    objects.push(
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
  });

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`;

  let document = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(document);
    document += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    document += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(document);
}
