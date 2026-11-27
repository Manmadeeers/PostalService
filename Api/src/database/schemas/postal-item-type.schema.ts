import { EntitySchema } from 'typeorm';

export interface PostalItemType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const PostalItemTypeSchema = new EntitySchema<PostalItemType>({
  name: 'PostalItemType',
  tableName: 'postal_item_types',
  columns: {
    id: {
      type: 'uuid',
      primary: true,
      generated: 'uuid',
    },
    code: {
      type: 'varchar',
      length: 32,
      unique: true,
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
    isActive: {
      name: 'is_active',
      type: 'boolean',
      default: true,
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
