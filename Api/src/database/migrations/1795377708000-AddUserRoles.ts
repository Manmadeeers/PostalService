import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserRoles1795377708000 implements MigrationInterface {
  name = 'AddUserRoles1795377708000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "role" character varying(32) NOT NULL DEFAULT 'client'
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'admin'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"
    `);
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN "role"
    `);
  }
}
