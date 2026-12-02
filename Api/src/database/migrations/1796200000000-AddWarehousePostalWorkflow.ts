import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWarehousePostalWorkflow1796200000000 implements MigrationInterface {
  name = 'AddWarehousePostalWorkflow1796200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "postal_item_statuses" ("code", "name", "description", "is_final")
      VALUES
        ('to_warehouse', 'In transit to warehouse', 'Postal item is moving from the origin office to its assigned warehouse', false),
        ('at_warehouse', 'At warehouse', 'Postal item was accepted by the warehouse operator', false),
        ('handed_to_contractor', 'Handed to contractor', 'Postal item was handed over to the assigned contractor', false),
        ('delivered_to_office', 'Delivered to post office', 'Postal item arrived at the destination post office', false),
        ('issued', 'Issued', 'Postal item was handed to the recipient', true)
      ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "description" = EXCLUDED."description",
        "is_final" = EXCLUDED."is_final"
    `);

    await queryRunner.query(`
      UPDATE "postal_items"
      SET "current_status_code" = CASE
        WHEN "current_status_code" = 'ready_for_pickup' THEN 'delivered_to_office'
        WHEN "current_status_code" = 'collected' THEN 'issued'
        ELSE "current_status_code"
      END
      WHERE "current_status_code" IN ('ready_for_pickup', 'collected')
    `);
    await queryRunner.query(`
      UPDATE "postal_item_events"
      SET "status_code" = CASE
        WHEN "status_code" = 'ready_for_pickup' THEN 'delivered_to_office'
        WHEN "status_code" = 'collected' THEN 'issued'
        ELSE "status_code"
      END
      WHERE "status_code" IN ('ready_for_pickup', 'collected')
    `);
    await queryRunner.query(`
      DELETE FROM "postal_item_statuses"
      WHERE "code" IN ('ready_for_pickup', 'collected')
    `);

    await queryRunner.query(`
      ALTER TABLE "postal_items"
      ADD COLUMN "warehouse_office_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "postal_items"
      ADD CONSTRAINT "fk_postal_items_warehouse_office"
      FOREIGN KEY ("warehouse_office_id") REFERENCES "post_offices"("id")
      ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_postal_items_warehouse_office"
      ON "postal_items" ("warehouse_office_id")
    `);
    await queryRunner.query(`
      UPDATE "postal_items" item
      SET "warehouse_office_id" = (
        SELECT warehouse."id"
        FROM "post_offices" origin
        JOIN "post_offices" warehouse
          ON warehouse."is_warehouse" = true
         AND LOWER(warehouse."city") = LOWER(origin."city")
        WHERE origin."id" = item."origin_office_id"
        ORDER BY
          CASE WHEN warehouse."id" = origin."id" THEN 0 ELSE 1 END ASC,
          warehouse."post_index" ASC
        LIMIT 1
      )
      WHERE item."contractor_id" IS NOT NULL
        AND item."warehouse_office_id" IS NULL
    `);
    await queryRunner.query(`
      INSERT INTO "postal_item_events" (
        "postal_item_id",
        "status_code",
        "office_id",
        "actor_user_id",
        "comment"
      )
      SELECT
        item."id",
        'handed_to_contractor',
        COALESCE(item."warehouse_office_id", item."current_office_id"),
        NULL,
        'Migrated from the previous carrier handoff workflow'
      FROM "postal_items" item
      WHERE item."carrier_status" = 'accepted'
        AND item."current_status_code" = 'accepted'
    `);
    await queryRunner.query(`
      UPDATE "postal_items"
      SET
        "current_status_code" = 'handed_to_contractor',
        "current_office_id" = COALESCE(
          "warehouse_office_id",
          "current_office_id"
        )
      WHERE "carrier_status" = 'accepted'
        AND "current_status_code" = 'accepted'
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_postal_items_warehouse_office"');
    await queryRunner.query(`
      ALTER TABLE "postal_items"
      DROP CONSTRAINT "fk_postal_items_warehouse_office"
    `);
    await queryRunner.query(`
      ALTER TABLE "postal_items"
      DROP COLUMN "warehouse_office_id"
    `);

    await queryRunner.query(`
      INSERT INTO "postal_item_statuses" ("code", "name", "description", "is_final")
      VALUES
        ('ready_for_pickup', 'Ready for pickup', 'Postal item arrived at the destination office', false),
        ('collected', 'Collected', 'Postal item handed to the recipient', true)
      ON CONFLICT ("code") DO NOTHING
    `);
    await queryRunner.query(`
      UPDATE "postal_items"
      SET "current_status_code" = CASE
        WHEN "current_status_code" = 'delivered_to_office' THEN 'ready_for_pickup'
        WHEN "current_status_code" = 'issued' THEN 'collected'
        WHEN "current_status_code" IN (
          'to_warehouse',
          'at_warehouse',
          'handed_to_contractor'
        ) THEN 'accepted'
        ELSE "current_status_code"
      END
      WHERE "current_status_code" IN (
        'to_warehouse',
        'at_warehouse',
        'handed_to_contractor',
        'delivered_to_office',
        'issued'
      )
    `);
    await queryRunner.query(`
      UPDATE "postal_item_events"
      SET "status_code" = CASE
        WHEN "status_code" = 'delivered_to_office' THEN 'ready_for_pickup'
        WHEN "status_code" = 'issued' THEN 'collected'
        WHEN "status_code" IN (
          'to_warehouse',
          'at_warehouse',
          'handed_to_contractor'
        ) THEN 'accepted'
        ELSE "status_code"
      END
      WHERE "status_code" IN (
        'to_warehouse',
        'at_warehouse',
        'handed_to_contractor',
        'delivered_to_office',
        'issued'
      )
    `);
    await queryRunner.query(`
      DELETE FROM "postal_item_statuses"
      WHERE "code" IN (
        'to_warehouse',
        'at_warehouse',
        'handed_to_contractor',
        'delivered_to_office',
        'issued'
      )
    `);
  }
}
