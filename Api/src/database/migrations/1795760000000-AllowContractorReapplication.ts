import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowContractorReapplication1795760000000 implements MigrationInterface {
  name = 'AllowContractorReapplication1795760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "contractor_applications"
      DROP CONSTRAINT "uq_contractor_applications_registration"
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_contractor_applications_active_registration"
      ON "contractor_applications" ("registration_number")
      WHERE "status" IN ('pending', 'approved')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX "uq_contractor_applications_active_registration"',
    );
    await queryRunner.query(`
      ALTER TABLE "contractor_applications"
      ADD CONSTRAINT "uq_contractor_applications_registration"
      UNIQUE ("registration_number")
    `);
  }
}
