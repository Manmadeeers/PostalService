import type { PostalItemStatusCode } from '../../database/schemas/postal-item-status.schema.js';
import type { OperatorRole } from '../../database/schemas/user.schema.js';

export const POSTAL_ITEM_STATUS_TRANSITIONS: Readonly<
  Record<PostalItemStatusCode, readonly PostalItemStatusCode[]>
> = {
  created: ['accepted', 'cancelled', 'rejected'],
  accepted: ['to_warehouse', 'returned'],
  to_warehouse: ['at_warehouse', 'returned'],
  at_warehouse: ['handed_to_contractor', 'returned'],
  handed_to_contractor: ['in_transit', 'returned'],
  in_transit: ['delivered_to_office', 'returned'],
  delivered_to_office: ['issued', 'returned'],
  issued: [],
  cancelled: [],
  rejected: [],
  returned: [],
};

export const OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS: Readonly<
  Record<PostalItemStatusCode, readonly PostalItemStatusCode[]>
> = {
  created: ['accepted', 'rejected'],
  accepted: ['to_warehouse', 'returned'],
  to_warehouse: [],
  at_warehouse: [],
  handed_to_contractor: [],
  in_transit: [],
  delivered_to_office: ['issued', 'returned'],
  issued: [],
  cancelled: [],
  rejected: [],
  returned: [],
};

export const WAREHOUSE_OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS: Readonly<
  Record<PostalItemStatusCode, readonly PostalItemStatusCode[]>
> = {
  created: [],
  accepted: [],
  to_warehouse: ['at_warehouse', 'returned'],
  at_warehouse: ['returned'],
  handed_to_contractor: [],
  in_transit: [],
  delivered_to_office: [],
  issued: [],
  cancelled: [],
  rejected: [],
  returned: [],
};

export function canTransitionPostalItemStatus(
  currentStatus: PostalItemStatusCode,
  nextStatus: PostalItemStatusCode,
): boolean {
  return POSTAL_ITEM_STATUS_TRANSITIONS[currentStatus].includes(nextStatus);
}

export function getOperatorPostalItemTransitions(
  currentStatus: PostalItemStatusCode,
  role: OperatorRole = 'operator',
): readonly PostalItemStatusCode[] {
  return role === 'warehouse_operator'
    ? WAREHOUSE_OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS[currentStatus]
    : OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS[currentStatus];
}

export function canOperatorTransitionPostalItemStatus(
  currentStatus: PostalItemStatusCode,
  nextStatus: PostalItemStatusCode,
  role: OperatorRole = 'operator',
): boolean {
  return getOperatorPostalItemTransitions(currentStatus, role).includes(
    nextStatus,
  );
}
