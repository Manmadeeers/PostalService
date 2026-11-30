import { EntitySchema } from 'typeorm';

export interface PostOffice {
  id: string;
  postIndex: string;
  address: string;
  city: string | null;
  phone: string | null;
  isWarehouse: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const PostOfficeSchema = new EntitySchema<PostOffice>({
  name: 'PostOffice',
  tableName: 'post_offices',
  columns: {
    id: {
      type: 'uuid',
      primary: true,
      generated: 'uuid',
    },
    postIndex: {
      name: 'post_index',
      type: 'varchar',
      length: 32,
      unique: true,
    },
    address: {
      type: 'varchar',
      length: 500,
    },
    city: {
      type: 'varchar',
      length: 120,
      nullable: true,
    },
    phone: {
      type: 'varchar',
      length: 32,
      nullable: true,
    },
    isWarehouse: {
      name: 'is_warehouse',
      type: 'boolean',
      default: false,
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
