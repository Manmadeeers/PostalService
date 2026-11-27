import type { PostalItemStatusCode } from '../../database/schemas/postal-item-status.schema.js';

export const POSTAL_ITEM_STATUS_TRANSITIONS: Readonly<
  Record<PostalItemStatusCode, readonly PostalItemStatusCode[]>
> = {
  created: ['accepted', 'cancelled', 'rejected'],
  accepted: ['in_transit', 'returned'],
  in_transit: ['ready_for_pickup', 'returned'],
  ready_for_pickup: ['collected'],
  collected: [],
  cancelled: [],
  rejected: [],
  returned: [],
};

export const OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS: Readonly<
  Record<PostalItemStatusCode, readonly PostalItemStatusCode[]>
> = {
  created: ['accepted', 'rejected'],
  accepted: ['in_transit', 'returned'],
  in_transit: ['ready_for_pickup', 'returned'],
  ready_for_pickup: ['collected'],
  collected: [],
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
): readonly PostalItemStatusCode[] {
  return OPERATOR_POSTAL_ITEM_STATUS_TRANSITIONS[currentStatus];
}

export function canOperatorTransitionPostalItemStatus(
  currentStatus: PostalItemStatusCode,
  nextStatus: PostalItemStatusCode,
): boolean {
  return getOperatorPostalItemTransitions(currentStatus).includes(nextStatus);
}
