import { EntitySchema } from 'typeorm';
import type { PostalItemStatusCode } from './postal-item-status.schema.js';

export const POSTAL_ITEM_PAYMENT_METHODS = ['cash', 'card'] as const;
export type PostalItemPaymentMethod =
  (typeof POSTAL_ITEM_PAYMENT_METHODS)[number];

export interface PostalItem {
  id: string;
  trackingNumber: string;
  itemTypeId: string;
  senderId: string;
  recipientUserId: string | null;
  senderFullName: string;
  senderEmail: string;
  senderAddress: string | null;
  senderPhone: string | null;
  recipientFullName: string;
  recipientEmail: string | null;
  recipientAddress: string;
  recipientPhone: string | null;
  weightGrams: number;
  declaredValue: string;
  paymentMethod: PostalItemPaymentMethod;
  originOfficeId: string;
  destinationOfficeId: string;
  currentOfficeId: string;
  currentStatusCode: PostalItemStatusCode;
  createdAt: Date;
  updatedAt: Date;
}

export const PostalItemSchema = new EntitySchema<PostalItem>({
  name: 'PostalItem',
  tableName: 'postal_items',
  columns: {
    id: {
      type: 'uuid',
      primary: true,
      generated: 'uuid',
    },
    trackingNumber: {
      name: 'tracking_number',
      type: 'varchar',
      length: 32,
      unique: true,
    },
    itemTypeId: {
      name: 'item_type_id',
      type: 'uuid',
    },
    senderId: {
      name: 'sender_id',
      type: 'uuid',
    },
    recipientUserId: {
      name: 'recipient_user_id',
      type: 'uuid',
      nullable: true,
    },
    senderFullName: {
      name: 'sender_full_name',
      type: 'varchar',
      length: 200,
    },
    senderEmail: {
      name: 'sender_email',
      type: 'varchar',
      length: 320,
    },
    senderAddress: {
      name: 'sender_address',
      type: 'varchar',
      length: 500,
      nullable: true,
    },
    senderPhone: {
      name: 'sender_phone',
      type: 'varchar',
      length: 32,
      nullable: true,
    },
    recipientFullName: {
      name: 'recipient_full_name',
      type: 'varchar',
      length: 200,
    },
    recipientEmail: {
      name: 'recipient_email',
      type: 'varchar',
      length: 320,
      nullable: true,
    },
    recipientAddress: {
      name: 'recipient_address',
      type: 'varchar',
      length: 500,
    },
    recipientPhone: {
      name: 'recipient_phone',
      type: 'varchar',
      length: 32,
      nullable: true,
    },
    weightGrams: {
      name: 'weight_grams',
      type: 'integer',
    },
    declaredValue: {
      name: 'declared_value',
      type: 'numeric',
      precision: 12,
      scale: 2,
      default: 0,
    },
    paymentMethod: {
      name: 'payment_method',
      type: 'varchar',
      length: 16,
    },
    originOfficeId: {
      name: 'origin_office_id',
      type: 'uuid',
    },
    destinationOfficeId: {
      name: 'destination_office_id',
      type: 'uuid',
    },
    currentOfficeId: {
      name: 'current_office_id',
      type: 'uuid',
    },
    currentStatusCode: {
      name: 'current_status_code',
      type: 'varchar',
      length: 32,
      default: 'created',
    },
    createdAt: {
      name: 'created_at',
      type: 'timestamptz',
      createDate: true,
    },
    updatedAt: {
      name: 'updated_at',
      type: 'timestamptz',
      createDate: true,
      updateDate: true,
    },
  },
});
