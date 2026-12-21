export const POSTAL_ITEM_STATUSES = [
  "created",
  "accepted",
  "to_warehouse",
  "at_warehouse",
  "handed_to_contractor",
  "in_transit",
  "delivered_to_office",
  "issued",
  "cancelled",
  "rejected",
  "returned",
] as const;

export type PostalItemStatusCode = (typeof POSTAL_ITEM_STATUSES)[number];
export type PostalItemScope = "all" | "sent" | "received";
export type ItemScope = Exclude<PostalItemScope, "all">;
export type PaymentMethod = "cash" | "card";

export interface PostalItemQuote {
  flightId: string;
  estimatedDeliveryAt: string;
  shippingCost: string;
}

export interface PostalItemDraft {
  itemTypeId: string;
  destinationOfficeId: string;
  weightGrams: number;
  declaredValue: number;
  paymentMethod: PaymentMethod;
  recipient: {
    fullName: string;
    email: string | null;
    address: string;
    phone: string | null;
  };
}

export interface PostalItemType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface ClientPostOffice {
  id: string;
  postIndex: string;
  address: string;
  phone: string | null;
  city: string | null;
  isWarehouse: boolean;
}

export interface PostalItemStatus {
  code: PostalItemStatusCode;
  name: string;
  isFinal: boolean;
}

export interface PostalItemParty {
  userId: string | null;
  fullName: string;
  email: string | null;
  address: string | null;
  phone: string | null;
}

export interface PostalItemOffice {
  id: string;
  postIndex: string;
  address: string;
}

export interface CarrierAssignment {
  contractorId: string;
  organizationName: string | null;
  flightId: string;
  flightNumber: string;
  status:
    "awaiting_handover" | "accepted" | "in_transit" | "delivered" | "cancelled";
  reward: string;
  shippingCost: string;
  departureAt: string;
  arrivalAt: string;
  estimatedDeliveryAt: string;
  acceptedAt?: string | null;
}

export interface PostalItem {
  id: string;
  trackingNumber: string;
  scope: ItemScope;
  type: Pick<PostalItemType, "id" | "code" | "name">;
  status: PostalItemStatus;
  weightGrams: number;
  declaredValue: string;
  paymentMethod: PaymentMethod;
  sender: PostalItemParty;
  recipient: PostalItemParty;
  originOffice: PostalItemOffice;
  destinationOffice: PostalItemOffice;
  warehouseOffice: PostalItemOffice | null;
  currentOffice: PostalItemOffice;
  carrierAssignment: CarrierAssignment | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostalItemEvent {
  id: string;
  status: PostalItemStatus;
  office: PostalItemOffice | null;
  actorName: string | null;
  comment: string | null;
  createdAt: string;
}

export interface PostalItemDetail {
  item: PostalItem;
  history: PostalItemEvent[];
}

export interface PostalItemListResponse {
  items: PostalItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface PublicTrackingEvent {
  id: string;
  status: PostalItemStatus;
  office: { postIndex: string } | null;
  createdAt: string;
}

export interface PublicTracking {
  trackingNumber: string;
  type: { code: string; name: string };
  status: PostalItemStatus;
  originOffice: { postIndex: string };
  destinationOffice: { postIndex: string };
  warehouseOffice: { postIndex: string } | null;
  currentOffice: { postIndex: string };
  createdAt: string;
  updatedAt: string;
  history: PublicTrackingEvent[];
}

export function statusLabel(code: PostalItemStatusCode): string {
  const labels: Record<PostalItemStatusCode, string> = {
    created: "Created",
    accepted: "Accepted",
    to_warehouse: "In transit to warehouse",
    at_warehouse: "At warehouse",
    handed_to_contractor: "Handed to contractor",
    in_transit: "In transit",
    delivered_to_office: "Delivered to post office",
    issued: "Issued",
    cancelled: "Cancelled",
    rejected: "Rejected",
    returned: "Returned",
  };
  return labels[code];
}

export function statusTone(
  code: PostalItemStatusCode,
): "info" | "progress" | "success" | "danger" | "warning" {
  if (code === "issued") return "success";
  if (code === "cancelled" || code === "rejected") return "danger";
  if (code === "returned") return "warning";
  if (
    code === "accepted" ||
    code === "to_warehouse" ||
    code === "at_warehouse" ||
    code === "handed_to_contractor" ||
    code === "in_transit" ||
    code === "delivered_to_office"
  ) {
    return "progress";
  }
  return "info";
}

export function formatDateTime(
  value: string,
  language: "en" | "ru" = "en",
): string {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatWeight(
  grams: number,
  language: "en" | "ru" = "en",
): string {
  const locale = language === "ru" ? "ru-RU" : "en-GB";
  if (grams >= 1000) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(grams / 1000)} ${language === "ru" ? "кг" : "kg"}`;
  }
  return `${new Intl.NumberFormat(locale).format(grams)} ${language === "ru" ? "г" : "g"}`;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  return method === "card" ? "Card" : "Cash";
}

export function carrierStatusLabel(
  status: CarrierAssignment["status"],
): string {
  const labels: Record<CarrierAssignment["status"], string> = {
    awaiting_handover: "Awaiting handover",
    accepted: "Accepted by carrier",
    in_transit: "In transit",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return labels[status];
}
