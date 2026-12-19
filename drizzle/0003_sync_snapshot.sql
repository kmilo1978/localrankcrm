-- Migration: Sincronización automática PC <-> Móvil en Supabase
CREATE TABLE IF NOT EXISTS "crm_sync_snapshot" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "size_bytes" integer DEFAULT 0 NOT NULL,
  "updated_by" text DEFAULT 'web' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "crm_sync_snapshot_org_uq" ON "crm_sync_snapshot" ("organization_id");
