import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveEmailConfirmation1796500000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "postal_items" AS item
      SET "recipient_user_id" = account."id"
      FROM "users" AS account
      WHERE item."recipient_user_id" IS NULL
        AND account."email_verified_at" IS NULL
        AND account."role" = 'client'
        AND LOWER(item."recipient_email") = LOWER(account."email"::text)
    `);
    await queryRunner.query('DROP TABLE "email_verification_tokens"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "email_verified_at"',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN "email_verified_at" timestamptz',
    );
    await queryRunner.query('UPDATE "users" SET "email_verified_at" = now()');
    await queryRunner.query(`
      CREATE TABLE "email_verification_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "token_hash" character varying(64) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "consumed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_email_verification_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_email_verification_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX "uq_email_verification_tokens_user_id" ON "email_verification_tokens" ("user_id")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "uq_email_verification_tokens_token_hash" ON "email_verification_tokens" ("token_hash")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_email_verification_tokens_expires_at" ON "email_verification_tokens" ("expires_at")',
    );
  }
}
