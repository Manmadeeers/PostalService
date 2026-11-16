import { EntitySchema } from 'typeorm';

export interface EmailVerificationToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export const EmailVerificationTokenSchema =
  new EntitySchema<EmailVerificationToken>({
    name: 'EmailVerificationToken',
    tableName: 'email_verification_tokens',
    columns: {
      id: {
        type: 'uuid',
        primary: true,
        generated: 'uuid',
      },
      userId: {
        name: 'user_id',
        type: 'uuid',
      },
      tokenHash: {
        name: 'token_hash',
        type: 'varchar',
        length: 64,
        select: false,
      },
      expiresAt: {
        name: 'expires_at',
        type: 'timestamptz',
      },
      consumedAt: {
        name: 'consumed_at',
        type: 'timestamptz',
        nullable: true,
      },
      createdAt: {
        name: 'created_at',
        type: 'timestamptz',
        createDate: true,
      },
    },
  });
