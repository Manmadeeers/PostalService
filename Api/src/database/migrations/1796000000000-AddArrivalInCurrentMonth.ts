import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddArrivalInCurrentMonth1796000000000 implements MigrationInterface {
  name = 'AddArrivalInCurrentMonth1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "regular_flight_templates"
      ADD COLUMN "arrival_in_current_month" boolean
    `);
    await queryRunner.query(`
      UPDATE "regular_flight_templates"
      SET "arrival_in_current_month" = NOT (
        "arrival_day" < "departure_day"
        OR (
          "arrival_day" = "departure_day"
          AND "arrival_time" <= "departure_time"
        )
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "regular_flight_templates"
      ALTER COLUMN "arrival_in_current_month" SET NOT NULL
    `);
    await queryRunner.query(`
      UPDATE "contractor_applications" AS "application"
      SET "schedule_rows" = COALESCE((
        SELECT jsonb_agg(
          "row" || jsonb_build_object(
            'arrivalInCurrentMonth',
            NOT (
              ("row"->>'arrivalDay')::integer <
                ("row"->>'departureDay')::integer
              OR (
                ("row"->>'arrivalDay')::integer =
                  ("row"->>'departureDay')::integer
                AND "row"->>'arrivalTime' <= "row"->>'departureTime'
              )
            )
          )
        )
        FROM jsonb_array_elements("application"."schedule_rows") AS "row"
      ), '[]'::jsonb)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "contractor_applications" AS "application"
      SET "schedule_rows" = COALESCE((
        SELECT jsonb_agg("row" - 'arrivalInCurrentMonth')
        FROM jsonb_array_elements("application"."schedule_rows") AS "row"
      ), '[]'::jsonb)
    `);
    await queryRunner.query(`
      ALTER TABLE "regular_flight_templates"
      DROP COLUMN "arrival_in_current_month"
    `);
  }
}
