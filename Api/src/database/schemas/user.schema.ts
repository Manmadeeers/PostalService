import { EntitySchema } from 'typeorm';

export const USER_ROLES = [
  'client',
  'operator',
  'warehouse_operator',
  'support',
  'admin',
  'contractor',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const OPERATOR_ROLES = ['operator', 'warehouse_operator'] as const;
export type OperatorRole = (typeof OPERATOR_ROLES)[number];

export function isOperatorRole(role: UserRole): role is OperatorRole {
  return OPERATOR_ROLES.includes(role as OperatorRole);
}

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  role: UserRole;
  fullName: string | null;
  address: string | null;
  phone: string | null;
  officeId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = new EntitySchema<User>({
  name: 'User',
  tableName: 'users',
  columns: {
    id: {
      type: 'uuid',
      primary: true,
      generated: 'uuid',
    },
    email: {
      type: 'citext',
    },
    passwordHash: {
      name: 'password_hash',
      type: 'varchar',
      length: 255,
      select: false,
    },
    emailVerifiedAt: {
      name: 'email_verified_at',
      type: 'timestamptz',
      nullable: true,
    },
    role: {
      type: 'varchar',
      length: 32,
      default: 'client',
    },
    fullName: {
      name: 'full_name',
      type: 'varchar',
      length: 200,
      nullable: true,
    },
    address: {
      type: 'varchar',
      length: 500,
      nullable: true,
    },
    phone: {
      type: 'varchar',
      length: 32,
      nullable: true,
    },
    officeId: {
      name: 'office_id',
      type: 'uuid',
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
