-- Per-user section access (null = role default) and deactivation (inactive members cannot sign in or act).
ALTER TABLE "organization_memberships"
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "permissions" JSONB;
