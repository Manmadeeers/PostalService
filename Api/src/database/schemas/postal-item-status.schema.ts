import { EntitySchema } from 'typeorm';

export const POSTAL_ITEM_STATUS_CODES = [
  'created',
  'accepted',
  'to_warehouse',
  'at_warehouse',
  'handed_to_contractor',
  'in_transit',
  'delivered_to_office',
  'issued',
  'cancelled',
  'rejected',
  'returned',
] as const;

export type PostalItemStatusCode = (typeof POSTAL_ITEM_STATUS_CODES)[number];

export interface PostalItemStatus {
  code: PostalItemStatusCode;
  name: string;
  description: string | null;
  isFinal: boolean;
}

export const PostalItemStatusSchema = new EntitySchema<PostalItemStatus>({
  name: 'PostalItemStatus',
  tableName: 'postal_item_statuses',
  columns: {
    code: {
      type: 'varchar',
      length: 32,
      primary: true,
    },
    name: {
      type: 'varchar',
      length: 100,
    },
    description: {
      type: 'varchar',
      length: 500,
      nullable: true,
    },
    isFinal: {
      name: 'is_final',
      type: 'boolean',
      default: false,
    },
  },
});
