import type { PostalItemStatusCode } from "../postal-items/types";

export type ApplicationStatus = "pending" | "approved" | "rejected";
export type TariffRequestStatus = "pending" | "approved" | "rejected";
export type FlightStatus =
  "scheduled" | "in_transit" | "completed" | "cancelled";
export type CarrierStatus =
  "awaiting_handover" | "accepted" | "in_transit" | "delivered" | "cancelled";

export interface ContractorRoute {
  id?: string;
  originCity: string;
  destinationCity: string;
}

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
  pricePerKg: string;
  pricePer100Km: string;
  routes: ContractorRoute[];
  scheduleRows: ScheduleRow[];
  scheduleFileName: string;
  status: ApplicationStatus;
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TariffChangeRequest {
  id: string;
  contractorId: string;
  proposedPricePerKg: string;
  proposedPricePer100Km: string;
  status: TariffRequestStatus;
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  contractor?: ContractorProfile;
}

export interface ContractorProfile {
  id: string;
  userId: string;
  organizationName: string;
  registrationNumber: string;
  contactPerson: string;
  email: string;
  phone: string;
  pricePerKg: string;
  pricePer100Km: string;
  routes: ContractorRoute[];
  pendingTariffRequest: TariffChangeRequest | null;
  createdAt: string;
}

export interface ContractorFlight {
  id: string;
  flightNumber: string;
  transportType: string;
  originCity: string;
  destinationCity: string;
  departureAt: string;
  arrivalAt: string;
  arrivalMonth: string;
  distanceKm: number;
  maxWeightGrams: number;
  occupiedWeightGrams: number;
  freeWeightGrams: number;
  parcelCount: number;
  status: FlightStatus;
}

export interface ContractorFlightOption {
  id: string;
  flightNumber: string;
  originCity: string;
  destinationCity: string;
  departureAt: string;
}

export interface ContractorParcel {
  id: string;
  trackingNumber: string;
  weightGrams: number;
  postalStatus: PostalItemStatusCode;
  carrierStatus: CarrierStatus;
  reward: string;
  estimatedDeliveryAt: string;
  carrierAcceptedAt: string | null;
  originCity: string | null;
  destinationCity: string | null;
  flightId: string;
  flightNumber: string;
  departureAt: string;
  arrivalAt: string;
}

export interface Paginated<T, K extends string> {
  pagination: { page: number; limit: number; total: number; pages: number };
  // Named collections are represented at runtime; callers narrow by endpoint.
  [key: string]: T[] | Paginated<T, K>["pagination"];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export function carrierStatusLabel(status: CarrierStatus) {
  const labels: Record<CarrierStatus, string> = {
    awaiting_handover: "Awaiting handover",
    accepted: "Accepted by carrier",
    in_transit: "In transit",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return labels[status];
}

export function flightStatusLabel(status: FlightStatus) {
  const labels: Record<FlightStatus, string> = {
    scheduled: "Scheduled",
    in_transit: "In transit",
    completed: "Completed",
    cancelled: "Cancelled",
  };
  return labels[status];
}
