import { EntitySchema } from 'typeorm';
import type { PostalItemStatusCode } from './postal-item-status.schema.js';

export interface PostalItemEvent {
  id: string;
  postalItemId: string;
  statusCode: PostalItemStatusCode;
  officeId: string | null;
  actorUserId: string | null;
  comment: string | null;
  createdAt: Date;
}

export const PostalItemEventSchema = new EntitySchema<PostalItemEvent>({
  name: 'PostalItemEvent',
  tableName: 'postal_item_events',
  columns: {
    id: {
      type: 'uuid',
      primary: true,
      generated: 'uuid',
    },
    postalItemId: {
      name: 'postal_item_id',
      type: 'uuid',
    },
    statusCode: {
      name: 'status_code',
      type: 'varchar',
      length: 32,
    },
    officeId: {
      name: 'office_id',
      type: 'uuid',
      nullable: true,
    },
    actorUserId: {
      name: 'actor_user_id',
      type: 'uuid',
      nullable: true,
    },
    comment: {
      type: 'varchar',
      length: 1000,
      nullable: true,
    },
    createdAt: {
      name: 'created_at',
      type: 'timestamptz',
      createDate: true,
    },
  },
});
