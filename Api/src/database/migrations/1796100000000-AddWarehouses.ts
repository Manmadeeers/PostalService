import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWarehouses1796100000000 implements MigrationInterface {
  name = 'AddWarehouses1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "post_offices" ADD COLUMN "is_warehouse" boolean NOT NULL DEFAULT false',
    );
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"',
    );
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'operator', 'warehouse_operator', 'support', 'admin', 'contractor'))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "users" SET "role" = 'operator' WHERE "role" = 'warehouse_operator'`,
    );
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"',
    );
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'operator', 'support', 'admin', 'contractor'))`);
    await queryRunner.query(
      'ALTER TABLE "post_offices" DROP COLUMN "is_warehouse"',
    );
  }
}
