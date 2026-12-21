import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowZeroDistanceTariff1796400000000 implements MigrationInterface {
  name = 'AllowZeroDistanceTariff1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "contractor_applications"
      DROP CONSTRAINT "chk_contractor_applications_tariffs",
      ADD CONSTRAINT "chk_contractor_applications_tariffs"
      CHECK ("price_per_kg" > 0 AND "price_per_100_km" >= 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "contractors"
      DROP CONSTRAINT "chk_contractors_tariffs",
      ADD CONSTRAINT "chk_contractors_tariffs"
      CHECK ("price_per_kg" > 0 AND "price_per_100_km" >= 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "tariff_change_requests"
      DROP CONSTRAINT "chk_tariff_change_requests_values",
      ADD CONSTRAINT "chk_tariff_change_requests_values"
      CHECK ("proposed_price_per_kg" > 0 AND "proposed_price_per_100_km" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tariff_change_requests"
      DROP CONSTRAINT "chk_tariff_change_requests_values",
      ADD CONSTRAINT "chk_tariff_change_requests_values"
      CHECK ("proposed_price_per_kg" > 0 AND "proposed_price_per_100_km" > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "contractors"
      DROP CONSTRAINT "chk_contractors_tariffs",
      ADD CONSTRAINT "chk_contractors_tariffs"
      CHECK ("price_per_kg" > 0 AND "price_per_100_km" > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "contractor_applications"
      DROP CONSTRAINT "chk_contractor_applications_tariffs",
      ADD CONSTRAINT "chk_contractor_applications_tariffs"
      CHECK ("price_per_kg" > 0 AND "price_per_100_km" > 0)
    `);
  }
}
