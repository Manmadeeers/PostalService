import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostalItems1795650000000 implements MigrationInterface {
  name = 'AddPostalItems1795650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "postal_item_types" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" character varying(32) NOT NULL,
        "name" character varying(100) NOT NULL,
        "description" character varying(500),
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_postal_item_types" PRIMARY KEY ("id"),
        CONSTRAINT "uq_postal_item_types_code" UNIQUE ("code")
      )
    `);
    await queryRunner.query(`
      INSERT INTO "postal_item_types" ("code", "name", "description")
      VALUES
        ('parcel', 'Parcel', 'Standard parcel'),
        ('document', 'Document', 'Document envelope')
    `);

    await queryRunner.query(`
      CREATE TABLE "postal_item_statuses" (
        "code" character varying(32) NOT NULL,
        "name" character varying(100) NOT NULL,
        "description" character varying(500),
        "is_final" boolean NOT NULL DEFAULT false,
        CONSTRAINT "pk_postal_item_statuses" PRIMARY KEY ("code")
      )
    `);
    await queryRunner.query(`
      INSERT INTO "postal_item_statuses" (
        "code",
        "name",
        "description",
        "is_final"
      )
      VALUES
        ('created', 'Created', 'Postal item created by the client', false),
        ('accepted', 'Accepted', 'Postal item accepted at the origin office', false),
        ('in_transit', 'In transit', 'Postal item is moving between offices', false),
        ('ready_for_pickup', 'Ready for pickup', 'Postal item arrived at the destination office', false),
        ('collected', 'Collected', 'Postal item handed to the recipient', true),
        ('cancelled', 'Cancelled', 'Postal item cancelled before acceptance', true),
        ('rejected', 'Rejected', 'Postal item rejected during acceptance', true),
        ('returned', 'Returned', 'Postal item returned to the sender', true)
    `);

    await queryRunner.query(`
      CREATE TABLE "postal_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "tracking_number" character varying(32) NOT NULL,
        "item_type_id" uuid NOT NULL,
        "sender_id" uuid NOT NULL,
        "recipient_user_id" uuid,
        "sender_full_name" character varying(200) NOT NULL,
        "sender_email" character varying(320) NOT NULL,
        "sender_address" character varying(500),
        "sender_phone" character varying(32),
        "recipient_full_name" character varying(200) NOT NULL,
        "recipient_email" character varying(320),
        "recipient_address" character varying(500) NOT NULL,
        "recipient_phone" character varying(32),
        "weight_grams" integer NOT NULL,
        "declared_value" numeric(12, 2) NOT NULL DEFAULT 0,
        "payment_method" character varying(16) NOT NULL,
        "origin_office_id" uuid NOT NULL,
        "destination_office_id" uuid NOT NULL,
        "current_office_id" uuid NOT NULL,
        "current_status_code" character varying(32) NOT NULL DEFAULT 'created',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_postal_items" PRIMARY KEY ("id"),
        CONSTRAINT "uq_postal_items_tracking_number" UNIQUE ("tracking_number"),
        CONSTRAINT "chk_postal_items_weight_grams" CHECK ("weight_grams" > 0),
        CONSTRAINT "chk_postal_items_declared_value" CHECK ("declared_value" >= 0),
        CONSTRAINT "chk_postal_items_payment_method" CHECK ("payment_method" IN ('cash', 'card')),
        CONSTRAINT "fk_postal_items_type" FOREIGN KEY ("item_type_id")
          REFERENCES "postal_item_types"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_items_sender" FOREIGN KEY ("sender_id")
          REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_items_recipient_user" FOREIGN KEY ("recipient_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_postal_items_origin_office" FOREIGN KEY ("origin_office_id")
          REFERENCES "post_offices"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_items_destination_office" FOREIGN KEY ("destination_office_id")
          REFERENCES "post_offices"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_items_current_office" FOREIGN KEY ("current_office_id")
          REFERENCES "post_offices"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_items_current_status" FOREIGN KEY ("current_status_code")
          REFERENCES "postal_item_statuses"("code") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_sender_id" ON "postal_items" ("sender_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_recipient_user_id" ON "postal_items" ("recipient_user_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_current_status_code" ON "postal_items" ("current_status_code")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_origin_office_id" ON "postal_items" ("origin_office_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_destination_office_id" ON "postal_items" ("destination_office_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_current_office_id" ON "postal_items" ("current_office_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_created_at" ON "postal_items" ("created_at" DESC)',
    );

    await queryRunner.query(`
      CREATE TABLE "postal_item_events" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "postal_item_id" uuid NOT NULL,
        "status_code" character varying(32) NOT NULL,
        "office_id" uuid,
        "actor_user_id" uuid,
        "comment" character varying(1000),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_postal_item_events" PRIMARY KEY ("id"),
        CONSTRAINT "fk_postal_item_events_item" FOREIGN KEY ("postal_item_id")
          REFERENCES "postal_items"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_postal_item_events_status" FOREIGN KEY ("status_code")
          REFERENCES "postal_item_statuses"("code") ON DELETE RESTRICT,
        CONSTRAINT "fk_postal_item_events_office" FOREIGN KEY ("office_id")
          REFERENCES "post_offices"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_postal_item_events_actor" FOREIGN KEY ("actor_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_postal_item_events_item_created_at"
      ON "postal_item_events" ("postal_item_id", "created_at" ASC)
    `);
    await queryRunner.query(
      'CREATE INDEX "idx_postal_item_events_actor_user_id" ON "postal_item_events" ("actor_user_id")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "postal_item_events"');
    await queryRunner.query('DROP TABLE "postal_items"');
    await queryRunner.query('DROP TABLE "postal_item_statuses"');
    await queryRunner.query('DROP TABLE "postal_item_types"');
  }
}
