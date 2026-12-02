import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceOneWarehousePerCity1796300000000 implements MigrationInterface {
  name = 'EnforceOneWarehousePerCity1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "post_offices"
      ADD CONSTRAINT "chk_post_offices_warehouse_city"
      CHECK (
        "is_warehouse" = false
        OR ("city" IS NOT NULL AND BTRIM("city") <> '')
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_post_offices_one_warehouse_per_city"
      ON "post_offices" (LOWER(BTRIM("city")))
      WHERE "is_warehouse" = true AND "city" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX "uq_post_offices_one_warehouse_per_city"',
    );
    await queryRunner.query(`
      ALTER TABLE "post_offices"
      DROP CONSTRAINT "chk_post_offices_warehouse_city"
    `);
  }
}
