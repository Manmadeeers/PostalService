import type {
  PaymentMethod,
  PostalItemOffice,
  PostalItemParty,
  PostalItemStatus,
  PostalItemStatusCode,
  CarrierAssignment,
} from "../postal-items/types";

export type OperatorDirection = "all" | "current" | "incoming" | "outgoing";
export type OperatorTargetStatus = Extract<
  PostalItemStatusCode,
  | "accepted"
  | "rejected"
  | "to_warehouse"
  | "at_warehouse"
  | "handed_to_contractor"
  | "returned"
  | "issued"
>;

export interface OperatorOffice extends PostalItemOffice {
  phone: string | null;
  isWarehouse: boolean;
}

export interface OperatorDashboard {
  operator: {
    id: string;
    email: string;
    fullName: string | null;
    phone: string | null;
    role: "operator" | "warehouse_operator";
  };
  office: OperatorOffice;
  summary: {
    openTasks: number;
    processedToday: number;
    incomingItems: number;
    readyItems: number;
  };
}

export interface OperatorPostalItem {
  id: string;
  trackingNumber: string;
  type: { id: string; code: string; name: string };
  status: PostalItemStatus;
  allowedTransitions: OperatorTargetStatus[];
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
  canHandoffToCarrier: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OperatorPostalItemEvent {
  id: string;
  status: PostalItemStatus;
  office: PostalItemOffice | null;
  actor: { id: string; fullName: string | null } | null;
  comment: string | null;
  createdAt: string;
}

export interface OperatorPostalItemDetail {
  item: OperatorPostalItem;
  history: OperatorPostalItemEvent[];
}

export interface OperatorPostalItemListResponse {
  items: OperatorPostalItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export function directionLabel(direction: OperatorDirection): string {
  const labels: Record<OperatorDirection, string> = {
    all: "All visible items",
    current: "At this office",
    incoming: "Incoming",
    outgoing: "Originated here",
  };
  return labels[direction];
}

export function itemOfficeLabel(
  item: OperatorPostalItem,
  officeId: string,
): string {
  if (item.currentOffice.id === officeId) return "At this office";
  if (item.warehouseOffice?.id === officeId) return "Incoming";
  if (item.destinationOffice.id === officeId) return "Incoming";
  return "Originated here";
}
