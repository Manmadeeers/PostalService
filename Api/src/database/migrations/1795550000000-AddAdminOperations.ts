import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdminOperations1795550000000 implements MigrationInterface {
  name = 'AddAdminOperations1795550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'operator', 'support', 'admin'))
    `);
    await queryRunner.query(`
      CREATE TABLE "post_offices" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "post_index" character varying(32) NOT NULL,
        "address" character varying(500) NOT NULL,
        "phone" character varying(32),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_post_offices" PRIMARY KEY ("id"),
        CONSTRAINT "uq_post_offices_post_index" UNIQUE ("post_index")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN "office_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD CONSTRAINT "fk_users_office" FOREIGN KEY ("office_id")
      REFERENCES "post_offices"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_users_office_id" ON "users" ("office_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_users_office_id"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "fk_users_office"',
    );
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "office_id"');
    await queryRunner.query('DROP TABLE "post_offices"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"',
    );
    await queryRunner.query(`
      UPDATE "users" SET "role" = 'client' WHERE "role" NOT IN ('client', 'admin')
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'admin'))
    `);
  }
}
