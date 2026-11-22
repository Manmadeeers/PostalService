import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserProfiles1795379679000 implements MigrationInterface {
  name = 'AddUserProfiles1795379679000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "full_name" character varying(200),
      ADD COLUMN "address" character varying(500),
      ADD COLUMN "phone" character varying(32)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "phone",
      DROP COLUMN "address",
      DROP COLUMN "full_name"
    `);
  }
}
