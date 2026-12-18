-- Migration: Support Desk tables (Libredesk features integrated into LocalRank CRM)
-- Backwards compatible: adds new tables without altering existing conversation/message tables.

CREATE TABLE IF NOT EXISTS "support_macro" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "shortcut" text NOT NULL,
  "title" text NOT NULL,
  "body" text DEFAULT '' NOT NULL,
  "category" text DEFAULT 'General' NOT NULL,
  "channel" text DEFAULT 'both' NOT NULL,
  "actions" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "usage_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "support_macro_org_shortcut_uq" ON "support_macro" ("organization_id", "shortcut");

CREATE TABLE IF NOT EXISTS "support_sla_policy" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "priority" text NOT NULL,
  "first_response_minutes" integer DEFAULT 120 NOT NULL,
  "resolution_minutes" integer DEFAULT 1440 NOT NULL,
  "business_hours_only" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "support_sla_org_priority_uq" ON "support_sla_policy" ("organization_id", "priority");

CREATE TABLE IF NOT EXISTS "support_conversation_meta" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "conversation_id" text NOT NULL REFERENCES "conversation"("id") ON DELETE cascade,
  "status" text DEFAULT 'open' NOT NULL,
  "priority" text DEFAULT 'normal' NOT NULL,
  "assignee_user_id" text REFERENCES "user"("id") ON DELETE set null,
  "team" text,
  "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "snoozed_until" timestamp,
  "first_response_at" timestamp,
  "resolved_at" timestamp,
  "custom_attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "support_conv_meta_uq" ON "support_conversation_meta" ("conversation_id");
CREATE INDEX IF NOT EXISTS "support_conv_meta_org_status_idx" ON "support_conversation_meta" ("organization_id", "status");

CREATE TABLE IF NOT EXISTS "support_internal_note" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "conversation_id" text NOT NULL REFERENCES "conversation"("id") ON DELETE cascade,
  "author_user_id" text REFERENCES "user"("id") ON DELETE set null,
  "body" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "support_internal_note_conv_idx" ON "support_internal_note" ("organization_id", "conversation_id");

CREATE TABLE IF NOT EXISTS "support_csat_response" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "conversation_id" text NOT NULL REFERENCES "conversation"("id") ON DELETE cascade,
  "rating" integer NOT NULL,
  "comment" text,
  "submitted_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "support_csat_conv_uq" ON "support_csat_response" ("conversation_id");
CREATE INDEX IF NOT EXISTS "support_csat_org_idx" ON "support_csat_response" ("organization_id", "submitted_at");

CREATE TABLE IF NOT EXISTS "support_help_article" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "title" text NOT NULL,
  "slug" text NOT NULL,
  "category" text DEFAULT 'General' NOT NULL,
  "content" text NOT NULL,
  "language" text DEFAULT 'es' NOT NULL,
  "published" boolean DEFAULT false NOT NULL,
  "views" integer DEFAULT 0 NOT NULL,
  "helpful_yes" integer DEFAULT 0 NOT NULL,
  "helpful_no" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "support_help_org_slug_lang_uq" ON "support_help_article" ("organization_id", "slug", "language");

CREATE TABLE IF NOT EXISTS "support_audit_log" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE cascade,
  "type" text DEFAULT 'support' NOT NULL,
  "actor" text NOT NULL,
  "action" text NOT NULL,
  "detail" text DEFAULT '' NOT NULL,
  "target" text DEFAULT 'Soporte' NOT NULL,
  "status" text DEFAULT 'info' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "support_audit_org_idx" ON "support_audit_log" ("organization_id", "created_at");
