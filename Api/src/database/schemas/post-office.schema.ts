import { EntitySchema } from 'typeorm';

export interface PostOffice {
  id: string;
  postIndex: string;
  address: string;
  phone: string | null;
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
    phone: {
      type: 'varchar',
      length: 32,
      nullable: true,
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
