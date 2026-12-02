import { describe, expect, it } from 'vitest';
import {
  canOperatorTransitionPostalItemStatus,
  canTransitionPostalItemStatus,
  getOperatorPostalItemTransitions,
} from '../src/modules/postal-items/postal-item-status.js';

describe('warehouse-aware postal item status workflow', () => {
  it('defines the complete successful lifecycle', () => {
    const path = [
      'created',
      'accepted',
      'to_warehouse',
      'at_warehouse',
      'handed_to_contractor',
      'in_transit',
      'delivered_to_office',
      'issued',
    ] as const;

    for (let index = 0; index < path.length - 1; index += 1) {
      expect(
        canTransitionPostalItemStatus(path[index]!, path[index + 1]!),
      ).toBe(true);
    }
  });

  it('limits regular operators to origin and destination office actions', () => {
    expect(getOperatorPostalItemTransitions('created', 'operator')).toEqual([
      'accepted',
      'rejected',
    ]);
    expect(getOperatorPostalItemTransitions('accepted', 'operator')).toEqual([
      'to_warehouse',
      'returned',
    ]);
    expect(
      getOperatorPostalItemTransitions('delivered_to_office', 'operator'),
    ).toEqual(['issued', 'returned']);
    expect(
      canOperatorTransitionPostalItemStatus(
        'to_warehouse',
        'at_warehouse',
        'operator',
      ),
    ).toBe(false);
  });

  it('limits warehouse operators to warehouse receipt and return actions', () => {
    expect(
      getOperatorPostalItemTransitions('to_warehouse', 'warehouse_operator'),
    ).toEqual(['at_warehouse', 'returned']);
    expect(
      getOperatorPostalItemTransitions('at_warehouse', 'warehouse_operator'),
    ).toEqual(['returned']);
    expect(
      canOperatorTransitionPostalItemStatus(
        'created',
        'accepted',
        'warehouse_operator',
      ),
    ).toBe(false);
  });

  it.each(['issued', 'cancelled', 'rejected', 'returned'] as const)(
    'keeps %s final',
    (status) => {
      expect(getOperatorPostalItemTransitions(status, 'operator')).toEqual([]);
      expect(
        getOperatorPostalItemTransitions(status, 'warehouse_operator'),
      ).toEqual([]);
    },
  );
});
