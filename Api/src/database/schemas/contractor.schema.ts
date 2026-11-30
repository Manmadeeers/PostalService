import { EntitySchema } from 'typeorm';

export const CONTRACTOR_APPLICATION_STATUSES = [
  'pending',
  'approved',
  'rejected',
] as const;
export type ContractorApplicationStatus =
  (typeof CONTRACTOR_APPLICATION_STATUSES)[number];

export interface ScheduleRow {
  transportType: string;
  originCity: string;
  departureDay: number;
  departureTime: string;
  destinationCity: string;
  arrivalDay: number;
  arrivalTime: string;
  arrivalInCurrentMonth: boolean;
  distanceKm: number;
  maxWeightGrams: number;
}

export interface ContractorApplication {
  id: string;
  organizationName: string;
  registrationNumber: string;
  contactPerson: string;
  email: string;
  phone: string;
  passwordHash: string;
  pricePerKg: string;
  pricePer100Km: string;
  routes: Array<{ originCity: string; destinationCity: string }>;
  scheduleRows: ScheduleRow[];
  scheduleFileName: string;
  scheduleFile: Buffer;
  status: ContractorApplicationStatus;
  reviewComment: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const ContractorApplicationSchema =
  new EntitySchema<ContractorApplication>({
    name: 'ContractorApplication',
    tableName: 'contractor_applications',
    columns: {
      id: { type: 'uuid', primary: true, generated: 'uuid' },
      organizationName: {
        name: 'organization_name',
        type: 'varchar',
        length: 200,
      },
      registrationNumber: {
        name: 'registration_number',
        type: 'varchar',
        length: 100,
      },
      contactPerson: {
        name: 'contact_person',
        type: 'varchar',
        length: 200,
      },
      email: { type: 'citext' },
      phone: { type: 'varchar', length: 32 },
      passwordHash: {
        name: 'password_hash',
        type: 'varchar',
        length: 255,
        select: false,
      },
      pricePerKg: {
        name: 'price_per_kg',
        type: 'numeric',
        precision: 12,
        scale: 2,
      },
      pricePer100Km: {
        name: 'price_per_100_km',
        type: 'numeric',
        precision: 12,
        scale: 2,
      },
      routes: { type: 'jsonb' },
      scheduleRows: { name: 'schedule_rows', type: 'jsonb' },
      scheduleFileName: {
        name: 'schedule_file_name',
        type: 'varchar',
        length: 255,
      },
      scheduleFile: { name: 'schedule_file', type: 'bytea' },
      status: { type: 'varchar', length: 16, default: 'pending' },
      reviewComment: {
        name: 'review_comment',
        type: 'varchar',
        length: 1000,
        nullable: true,
      },
      reviewedBy: { name: 'reviewed_by', type: 'uuid', nullable: true },
      reviewedAt: { name: 'reviewed_at', type: 'timestamptz', nullable: true },
      createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
      updatedAt: {
        name: 'updated_at',
        type: 'timestamptz',
        createDate: true,
        updateDate: true,
      },
    },
  });

export interface Contractor {
  id: string;
  userId: string;
  applicationId: string;
  organizationName: string;
  registrationNumber: string;
  contactPerson: string;
  phone: string;
  pricePerKg: string;
  pricePer100Km: string;
  createdAt: Date;
  updatedAt: Date;
}

export const ContractorSchema = new EntitySchema<Contractor>({
  name: 'Contractor',
  tableName: 'contractors',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    userId: { name: 'user_id', type: 'uuid', unique: true },
    applicationId: {
      name: 'application_id',
      type: 'uuid',
      unique: true,
    },
    organizationName: {
      name: 'organization_name',
      type: 'varchar',
      length: 200,
    },
    registrationNumber: {
      name: 'registration_number',
      type: 'varchar',
      length: 100,
      unique: true,
    },
    contactPerson: {
      name: 'contact_person',
      type: 'varchar',
      length: 200,
    },
    phone: { type: 'varchar', length: 32 },
    pricePerKg: {
      name: 'price_per_kg',
      type: 'numeric',
      precision: 12,
      scale: 2,
    },
    pricePer100Km: {
      name: 'price_per_100_km',
      type: 'numeric',
      precision: 12,
      scale: 2,
    },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    updatedAt: {
      name: 'updated_at',
      type: 'timestamptz',
      createDate: true,
      updateDate: true,
    },
  },
});

export interface ContractorRoute {
  id: string;
  contractorId: string;
  originCity: string;
  destinationCity: string;
  createdAt: Date;
}

export const ContractorRouteSchema = new EntitySchema<ContractorRoute>({
  name: 'ContractorRoute',
  tableName: 'contractor_routes',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    contractorId: { name: 'contractor_id', type: 'uuid' },
    originCity: { name: 'origin_city', type: 'varchar', length: 120 },
    destinationCity: {
      name: 'destination_city',
      type: 'varchar',
      length: 120,
    },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
  },
});

export interface RegularFlightTemplate extends ScheduleRow {
  id: string;
  contractorId: string;
  createdAt: Date;
  updatedAt: Date;
}

export const RegularFlightTemplateSchema =
  new EntitySchema<RegularFlightTemplate>({
    name: 'RegularFlightTemplate',
    tableName: 'regular_flight_templates',
    columns: {
      id: { type: 'uuid', primary: true, generated: 'uuid' },
      contractorId: { name: 'contractor_id', type: 'uuid' },
      transportType: {
        name: 'transport_type',
        type: 'varchar',
        length: 80,
      },
      originCity: { name: 'origin_city', type: 'varchar', length: 120 },
      departureDay: { name: 'departure_day', type: 'smallint' },
      departureTime: { name: 'departure_time', type: 'time' },
      destinationCity: {
        name: 'destination_city',
        type: 'varchar',
        length: 120,
      },
      arrivalDay: { name: 'arrival_day', type: 'smallint' },
      arrivalTime: { name: 'arrival_time', type: 'time' },
      arrivalInCurrentMonth: {
        name: 'arrival_in_current_month',
        type: 'boolean',
      },
      distanceKm: { name: 'distance_km', type: 'integer' },
      maxWeightGrams: { name: 'max_weight_grams', type: 'integer' },
      createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
      updatedAt: {
        name: 'updated_at',
        type: 'timestamptz',
        createDate: true,
        updateDate: true,
      },
    },
  });

export const FLIGHT_STATUSES = [
  'scheduled',
  'in_transit',
  'completed',
  'cancelled',
] as const;
export type FlightStatus = (typeof FLIGHT_STATUSES)[number];

export interface ContractorFlight {
  id: string;
  contractorId: string;
  templateId: string | null;
  flightNumber: string;
  transportType: string;
  originCity: string;
  destinationCity: string;
  departureAt: Date;
  arrivalAt: Date;
  distanceKm: number;
  maxWeightGrams: number;
  status: FlightStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const ContractorFlightSchema = new EntitySchema<ContractorFlight>({
  name: 'ContractorFlight',
  tableName: 'contractor_flights',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    contractorId: { name: 'contractor_id', type: 'uuid' },
    templateId: { name: 'template_id', type: 'uuid', nullable: true },
    flightNumber: {
      name: 'flight_number',
      type: 'varchar',
      length: 40,
      unique: true,
    },
    transportType: {
      name: 'transport_type',
      type: 'varchar',
      length: 80,
    },
    originCity: { name: 'origin_city', type: 'varchar', length: 120 },
    destinationCity: {
      name: 'destination_city',
      type: 'varchar',
      length: 120,
    },
    departureAt: { name: 'departure_at', type: 'timestamptz' },
    arrivalAt: { name: 'arrival_at', type: 'timestamptz' },
    distanceKm: { name: 'distance_km', type: 'integer' },
    maxWeightGrams: { name: 'max_weight_grams', type: 'integer' },
    status: { type: 'varchar', length: 20, default: 'scheduled' },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    updatedAt: {
      name: 'updated_at',
      type: 'timestamptz',
      createDate: true,
      updateDate: true,
    },
  },
});

export const TARIFF_REQUEST_STATUSES = [
  'pending',
  'approved',
  'rejected',
] as const;
export type TariffRequestStatus = (typeof TARIFF_REQUEST_STATUSES)[number];

export interface TariffChangeRequest {
  id: string;
  contractorId: string;
  proposedPricePerKg: string;
  proposedPricePer100Km: string;
  status: TariffRequestStatus;
  reviewComment: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const TariffChangeRequestSchema = new EntitySchema<TariffChangeRequest>({
  name: 'TariffChangeRequest',
  tableName: 'tariff_change_requests',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    contractorId: { name: 'contractor_id', type: 'uuid' },
    proposedPricePerKg: {
      name: 'proposed_price_per_kg',
      type: 'numeric',
      precision: 12,
      scale: 2,
    },
    proposedPricePer100Km: {
      name: 'proposed_price_per_100_km',
      type: 'numeric',
      precision: 12,
      scale: 2,
    },
    status: { type: 'varchar', length: 16, default: 'pending' },
    reviewComment: {
      name: 'review_comment',
      type: 'varchar',
      length: 1000,
      nullable: true,
    },
    reviewedBy: { name: 'reviewed_by', type: 'uuid', nullable: true },
    reviewedAt: { name: 'reviewed_at', type: 'timestamptz', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    updatedAt: {
      name: 'updated_at',
      type: 'timestamptz',
      createDate: true,
      updateDate: true,
    },
  },
});

export interface ContractorTariffHistory {
  id: string;
  contractorId: string;
  pricePerKg: string;
  pricePer100Km: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  approvedBy: string | null;
  createdAt: Date;
}

export const ContractorTariffHistorySchema =
  new EntitySchema<ContractorTariffHistory>({
    name: 'ContractorTariffHistory',
    tableName: 'contractor_tariff_history',
    columns: {
      id: { type: 'uuid', primary: true, generated: 'uuid' },
      contractorId: { name: 'contractor_id', type: 'uuid' },
      pricePerKg: {
        name: 'price_per_kg',
        type: 'numeric',
        precision: 12,
        scale: 2,
      },
      pricePer100Km: {
        name: 'price_per_100_km',
        type: 'numeric',
        precision: 12,
        scale: 2,
      },
      effectiveFrom: { name: 'effective_from', type: 'timestamptz' },
      effectiveTo: {
        name: 'effective_to',
        type: 'timestamptz',
        nullable: true,
      },
      approvedBy: { name: 'approved_by', type: 'uuid', nullable: true },
      createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
    },
  });

export interface Notification {
  id: string;
  recipientUserId: string;
  type: string;
  title: string;
  message: string;
  payload: Record<string, unknown>;
  readAt: Date | null;
  createdAt: Date;
}

export const NotificationSchema = new EntitySchema<Notification>({
  name: 'Notification',
  tableName: 'notifications',
  columns: {
    id: { type: 'uuid', primary: true, generated: 'uuid' },
    recipientUserId: { name: 'recipient_user_id', type: 'uuid' },
    type: { type: 'varchar', length: 80 },
    title: { type: 'varchar', length: 200 },
    message: { type: 'varchar', length: 1000 },
    payload: { type: 'jsonb', default: {} },
    readAt: { name: 'read_at', type: 'timestamptz', nullable: true },
    createdAt: { name: 'created_at', type: 'timestamptz', createDate: true },
  },
});
