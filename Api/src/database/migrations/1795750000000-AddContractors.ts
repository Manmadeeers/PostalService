import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractors1795750000000 implements MigrationInterface {
  name = 'AddContractors1795750000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"',
    );
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'operator', 'support', 'admin', 'contractor'))`);
    await queryRunner.query(
      'ALTER TABLE "post_offices" ADD COLUMN "city" character varying(120)',
    );

    await queryRunner.query(`CREATE TABLE "contractor_applications" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "organization_name" character varying(200) NOT NULL,
      "registration_number" character varying(100) NOT NULL,
      "contact_person" character varying(200) NOT NULL,
      "email" citext NOT NULL,
      "phone" character varying(32) NOT NULL,
      "password_hash" character varying(255) NOT NULL,
      "price_per_kg" numeric(12,2) NOT NULL,
      "price_per_100_km" numeric(12,2) NOT NULL,
      "routes" jsonb NOT NULL,
      "schedule_rows" jsonb NOT NULL,
      "schedule_file_name" character varying(255) NOT NULL,
      "schedule_file" bytea NOT NULL,
      "status" character varying(16) NOT NULL DEFAULT 'pending',
      "review_comment" character varying(1000),
      "reviewed_by" uuid,
      "reviewed_at" TIMESTAMP WITH TIME ZONE,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_contractor_applications" PRIMARY KEY ("id"),
      CONSTRAINT "uq_contractor_applications_registration" UNIQUE ("registration_number"),
      CONSTRAINT "chk_contractor_applications_status" CHECK ("status" IN ('pending','approved','rejected')),
      CONSTRAINT "chk_contractor_applications_tariffs" CHECK ("price_per_kg" > 0 AND "price_per_100_km" > 0),
      CONSTRAINT "fk_contractor_applications_reviewer" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_contractor_applications_pending_email"
      ON "contractor_applications" ("email") WHERE "status" = 'pending'`);

    await queryRunner.query(`CREATE TABLE "contractors" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL,
      "application_id" uuid NOT NULL, "organization_name" character varying(200) NOT NULL,
      "registration_number" character varying(100) NOT NULL, "contact_person" character varying(200) NOT NULL,
      "phone" character varying(32) NOT NULL, "price_per_kg" numeric(12,2) NOT NULL,
      "price_per_100_km" numeric(12,2) NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_contractors" PRIMARY KEY ("id"), CONSTRAINT "uq_contractors_user" UNIQUE ("user_id"),
      CONSTRAINT "uq_contractors_application" UNIQUE ("application_id"), CONSTRAINT "uq_contractors_registration" UNIQUE ("registration_number"),
      CONSTRAINT "chk_contractors_tariffs" CHECK ("price_per_kg" > 0 AND "price_per_100_km" > 0),
      CONSTRAINT "fk_contractors_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      CONSTRAINT "fk_contractors_application" FOREIGN KEY ("application_id") REFERENCES "contractor_applications"("id") ON DELETE RESTRICT
    )`);
    await queryRunner.query(`CREATE TABLE "contractor_routes" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "contractor_id" uuid NOT NULL,
      "origin_city" character varying(120) NOT NULL, "destination_city" character varying(120) NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_contractor_routes" PRIMARY KEY ("id"),
      CONSTRAINT "uq_contractor_routes_direction" UNIQUE ("contractor_id","origin_city","destination_city"),
      CONSTRAINT "fk_contractor_routes_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(`CREATE TABLE "regular_flight_templates" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "contractor_id" uuid NOT NULL,
      "transport_type" character varying(80) NOT NULL, "origin_city" character varying(120) NOT NULL,
      "departure_day" smallint NOT NULL, "departure_time" time NOT NULL,
      "destination_city" character varying(120) NOT NULL, "arrival_day" smallint NOT NULL,
      "arrival_time" time NOT NULL, "distance_km" integer NOT NULL, "max_weight_grams" integer NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_regular_flight_templates" PRIMARY KEY ("id"),
      CONSTRAINT "chk_regular_flight_template_days" CHECK ("departure_day" BETWEEN 1 AND 31 AND "arrival_day" BETWEEN 1 AND 31),
      CONSTRAINT "chk_regular_flight_template_values" CHECK ("distance_km" > 0 AND "max_weight_grams" > 0),
      CONSTRAINT "fk_regular_flight_templates_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(`CREATE TABLE "contractor_flights" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "contractor_id" uuid NOT NULL, "template_id" uuid,
      "flight_number" character varying(40) NOT NULL, "transport_type" character varying(80) NOT NULL,
      "origin_city" character varying(120) NOT NULL, "destination_city" character varying(120) NOT NULL,
      "departure_at" TIMESTAMP WITH TIME ZONE NOT NULL, "arrival_at" TIMESTAMP WITH TIME ZONE NOT NULL,
      "distance_km" integer NOT NULL, "max_weight_grams" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'scheduled',
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_contractor_flights" PRIMARY KEY ("id"), CONSTRAINT "uq_contractor_flights_number" UNIQUE ("flight_number"),
      CONSTRAINT "uq_contractor_flights_template_departure" UNIQUE ("template_id","departure_at"),
      CONSTRAINT "chk_contractor_flights_status" CHECK ("status" IN ('scheduled','in_transit','completed','cancelled')),
      CONSTRAINT "chk_contractor_flights_values" CHECK ("arrival_at" > "departure_at" AND "distance_km" > 0 AND "max_weight_grams" > 0),
      CONSTRAINT "fk_contractor_flights_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE CASCADE,
      CONSTRAINT "fk_contractor_flights_template" FOREIGN KEY ("template_id") REFERENCES "regular_flight_templates"("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(
      'CREATE INDEX "idx_contractor_flights_lookup" ON "contractor_flights" ("origin_city","destination_city","departure_at","status")',
    );

    await queryRunner.query(`CREATE TABLE "tariff_change_requests" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "contractor_id" uuid NOT NULL,
      "proposed_price_per_kg" numeric(12,2) NOT NULL, "proposed_price_per_100_km" numeric(12,2) NOT NULL,
      "status" character varying(16) NOT NULL DEFAULT 'pending', "review_comment" character varying(1000),
      "reviewed_by" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_tariff_change_requests" PRIMARY KEY ("id"),
      CONSTRAINT "chk_tariff_change_requests_status" CHECK ("status" IN ('pending','approved','rejected')),
      CONSTRAINT "chk_tariff_change_requests_values" CHECK ("proposed_price_per_kg" > 0 AND "proposed_price_per_100_km" > 0),
      CONSTRAINT "fk_tariff_change_requests_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE CASCADE,
      CONSTRAINT "fk_tariff_change_requests_reviewer" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "uq_tariff_change_requests_pending"
      ON "tariff_change_requests" ("contractor_id") WHERE "status" = 'pending'`);
    await queryRunner.query(`CREATE TABLE "contractor_tariff_history" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "contractor_id" uuid NOT NULL,
      "price_per_kg" numeric(12,2) NOT NULL, "price_per_100_km" numeric(12,2) NOT NULL,
      "effective_from" TIMESTAMP WITH TIME ZONE NOT NULL, "effective_to" TIMESTAMP WITH TIME ZONE,
      "approved_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_contractor_tariff_history" PRIMARY KEY ("id"),
      CONSTRAINT "fk_contractor_tariff_history_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE CASCADE,
      CONSTRAINT "fk_contractor_tariff_history_approver" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(`CREATE TABLE "notifications" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(), "recipient_user_id" uuid NOT NULL,
      "type" character varying(80) NOT NULL, "title" character varying(200) NOT NULL,
      "message" character varying(1000) NOT NULL, "payload" jsonb NOT NULL DEFAULT '{}',
      "read_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "pk_notifications" PRIMARY KEY ("id"),
      CONSTRAINT "fk_notifications_user" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_recipient_created" ON "notifications" ("recipient_user_id","created_at" DESC)',
    );

    await queryRunner.query(`ALTER TABLE "postal_items"
      ADD COLUMN "contractor_id" uuid, ADD COLUMN "contractor_flight_id" uuid,
      ADD COLUMN "carrier_status" character varying(24), ADD COLUMN "carrier_reward" numeric(12,2),
      ADD COLUMN "client_shipping_cost" numeric(12,2), ADD COLUMN "estimated_delivery_at" TIMESTAMP WITH TIME ZONE,
      ADD COLUMN "carrier_accepted_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "postal_items" ADD CONSTRAINT "chk_postal_items_carrier_status"
      CHECK ("carrier_status" IS NULL OR "carrier_status" IN ('awaiting_handover','accepted','in_transit','delivered','cancelled'))`);
    await queryRunner.query(
      'ALTER TABLE "postal_items" ADD CONSTRAINT "fk_postal_items_contractor" FOREIGN KEY ("contractor_id") REFERENCES "contractors"("id") ON DELETE SET NULL',
    );
    await queryRunner.query(
      'ALTER TABLE "postal_items" ADD CONSTRAINT "fk_postal_items_flight" FOREIGN KEY ("contractor_flight_id") REFERENCES "contractor_flights"("id") ON DELETE SET NULL',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_contractor" ON "postal_items" ("contractor_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_postal_items_flight" ON "postal_items" ("contractor_flight_id")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "postal_items" DROP COLUMN "carrier_accepted_at", DROP COLUMN "estimated_delivery_at", DROP COLUMN "client_shipping_cost", DROP COLUMN "carrier_reward", DROP COLUMN "carrier_status", DROP COLUMN "contractor_flight_id", DROP COLUMN "contractor_id"',
    );
    await queryRunner.query('DROP TABLE "notifications"');
    await queryRunner.query('DROP TABLE "contractor_tariff_history"');
    await queryRunner.query('DROP TABLE "tariff_change_requests"');
    await queryRunner.query('DROP TABLE "contractor_flights"');
    await queryRunner.query('DROP TABLE "regular_flight_templates"');
    await queryRunner.query('DROP TABLE "contractor_routes"');
    await queryRunner.query('DROP TABLE "contractors"');
    await queryRunner.query('DROP TABLE "contractor_applications"');
    await queryRunner.query('ALTER TABLE "post_offices" DROP COLUMN "city"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP CONSTRAINT "chk_users_role"',
    );
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "chk_users_role"
      CHECK ("role" IN ('client', 'operator', 'support', 'admin'))`);
  }
}
