-- Shop isolation: every business row belongs to one organization.
-- Backfills all existing rows to the Mastercraft shop, then enforces NOT NULL.
DO $$ BEGIN
  IF (SELECT count(*) FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision') <> 1 THEN
    RAISE EXCEPTION 'Shop organization (slug mastercraft-auto-repair-collision) not found exactly once; aborting';
  END IF;
END $$;

ALTER TABLE "customers" ADD COLUMN "organizationId" TEXT;
UPDATE "customers" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "customers" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "customers" ADD CONSTRAINT "customers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "customers_organizationId_idx" ON "customers"("organizationId");

ALTER TABLE "vehicles" ADD COLUMN "organizationId" TEXT;
UPDATE "vehicles" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "vehicles" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "vehicles_organizationId_idx" ON "vehicles"("organizationId");

ALTER TABLE "claims" ADD COLUMN "organizationId" TEXT;
UPDATE "claims" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "claims" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "claims" ADD CONSTRAINT "claims_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "claims_organizationId_idx" ON "claims"("organizationId");

ALTER TABLE "claim_follow_ups" ADD COLUMN "organizationId" TEXT;
UPDATE "claim_follow_ups" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "claim_follow_ups" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "claim_follow_ups" ADD CONSTRAINT "claim_follow_ups_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "claim_follow_ups_organizationId_idx" ON "claim_follow_ups"("organizationId");

ALTER TABLE "estimates" ADD COLUMN "organizationId" TEXT;
UPDATE "estimates" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "estimates" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "estimates" ADD CONSTRAINT "estimates_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "estimates_organizationId_idx" ON "estimates"("organizationId");

ALTER TABLE "estimate_line_items" ADD COLUMN "organizationId" TEXT;
UPDATE "estimate_line_items" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "estimate_line_items" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "estimate_line_items" ADD CONSTRAINT "estimate_line_items_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "estimate_line_items_organizationId_idx" ON "estimate_line_items"("organizationId");

ALTER TABLE "jobs" ADD COLUMN "organizationId" TEXT;
UPDATE "jobs" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "jobs" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "jobs_organizationId_idx" ON "jobs"("organizationId");

ALTER TABLE "historical_import_records" ADD COLUMN "organizationId" TEXT;
UPDATE "historical_import_records" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "historical_import_records" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "historical_import_records" ADD CONSTRAINT "historical_import_records_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "historical_import_records_organizationId_idx" ON "historical_import_records"("organizationId");

ALTER TABLE "inspections" ADD COLUMN "organizationId" TEXT;
UPDATE "inspections" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "inspections" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "inspections_organizationId_idx" ON "inspections"("organizationId");

ALTER TABLE "job_expenses" ADD COLUMN "organizationId" TEXT;
UPDATE "job_expenses" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "job_expenses" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "job_expenses" ADD CONSTRAINT "job_expenses_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "job_expenses_organizationId_idx" ON "job_expenses"("organizationId");

ALTER TABLE "job_payments" ADD COLUMN "organizationId" TEXT;
UPDATE "job_payments" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "job_payments" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "job_payments" ADD CONSTRAINT "job_payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "job_payments_organizationId_idx" ON "job_payments"("organizationId");

ALTER TABLE "job_parts" ADD COLUMN "organizationId" TEXT;
UPDATE "job_parts" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "job_parts" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "job_parts" ADD CONSTRAINT "job_parts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "job_parts_organizationId_idx" ON "job_parts"("organizationId");

ALTER TABLE "job_status_history" ADD COLUMN "organizationId" TEXT;
UPDATE "job_status_history" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "job_status_history" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "job_status_history" ADD CONSTRAINT "job_status_history_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "job_status_history_organizationId_idx" ON "job_status_history"("organizationId");

ALTER TABLE "finance_entries" ADD COLUMN "organizationId" TEXT;
UPDATE "finance_entries" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "finance_entries" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "finance_entries_organizationId_idx" ON "finance_entries"("organizationId");

ALTER TABLE "bank_statements" ADD COLUMN "organizationId" TEXT;
UPDATE "bank_statements" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "bank_statements" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "bank_statements_organizationId_idx" ON "bank_statements"("organizationId");

ALTER TABLE "bank_transactions" ADD COLUMN "organizationId" TEXT;
UPDATE "bank_transactions" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "bank_transactions" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "bank_transactions_organizationId_idx" ON "bank_transactions"("organizationId");

ALTER TABLE "finance_entry_documents" ADD COLUMN "organizationId" TEXT;
UPDATE "finance_entry_documents" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "finance_entry_documents" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "finance_entry_documents" ADD CONSTRAINT "finance_entry_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "finance_entry_documents_organizationId_idx" ON "finance_entry_documents"("organizationId");

ALTER TABLE "employees" ADD COLUMN "organizationId" TEXT;
UPDATE "employees" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "employees" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "employees" ADD CONSTRAINT "employees_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "employees_organizationId_idx" ON "employees"("organizationId");

ALTER TABLE "pay_runs" ADD COLUMN "organizationId" TEXT;
UPDATE "pay_runs" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "pay_runs" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "pay_runs_organizationId_idx" ON "pay_runs"("organizationId");

ALTER TABLE "tax_settings" ADD COLUMN "organizationId" TEXT;
UPDATE "tax_settings" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "tax_settings" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "tax_settings" ADD CONSTRAINT "tax_settings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "tax_settings_organizationId_idx" ON "tax_settings"("organizationId");

ALTER TABLE "payroll_payments" ADD COLUMN "organizationId" TEXT;
UPDATE "payroll_payments" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "payroll_payments" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "payroll_payments" ADD CONSTRAINT "payroll_payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "payroll_payments_organizationId_idx" ON "payroll_payments"("organizationId");

ALTER TABLE "rental_tenants" ADD COLUMN "organizationId" TEXT;
UPDATE "rental_tenants" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "rental_tenants" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "rental_tenants" ADD CONSTRAINT "rental_tenants_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "rental_tenants_organizationId_idx" ON "rental_tenants"("organizationId");

ALTER TABLE "rental_payments" ADD COLUMN "organizationId" TEXT;
UPDATE "rental_payments" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "rental_payments" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "rental_payments" ADD CONSTRAINT "rental_payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "rental_payments_organizationId_idx" ON "rental_payments"("organizationId");

ALTER TABLE "bank_accounts" ADD COLUMN "organizationId" TEXT;
UPDATE "bank_accounts" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "bank_accounts" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "bank_accounts_organizationId_idx" ON "bank_accounts"("organizationId");

ALTER TABLE "invoices" ADD COLUMN "organizationId" TEXT;
UPDATE "invoices" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "invoices" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "invoices_organizationId_idx" ON "invoices"("organizationId");

ALTER TABLE "invoice_line_items" ADD COLUMN "organizationId" TEXT;
UPDATE "invoice_line_items" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "invoice_line_items" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "invoice_line_items_organizationId_idx" ON "invoice_line_items"("organizationId");

ALTER TABLE "payments" ADD COLUMN "organizationId" TEXT;
UPDATE "payments" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "payments" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "payments" ADD CONSTRAINT "payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "payments_organizationId_idx" ON "payments"("organizationId");

ALTER TABLE "recurring_expenses" ADD COLUMN "organizationId" TEXT;
UPDATE "recurring_expenses" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "recurring_expenses" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "recurring_expenses_organizationId_idx" ON "recurring_expenses"("organizationId");

ALTER TABLE "recurring_expense_payments" ADD COLUMN "organizationId" TEXT;
UPDATE "recurring_expense_payments" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "recurring_expense_payments" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "recurring_expense_payments" ADD CONSTRAINT "recurring_expense_payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "recurring_expense_payments_organizationId_idx" ON "recurring_expense_payments"("organizationId");

ALTER TABLE "repair_authorizations" ADD COLUMN "organizationId" TEXT;
UPDATE "repair_authorizations" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "repair_authorizations" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "repair_authorizations" ADD CONSTRAINT "repair_authorizations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "repair_authorizations_organizationId_idx" ON "repair_authorizations"("organizationId");

ALTER TABLE "claim_documents" ADD COLUMN "organizationId" TEXT;
UPDATE "claim_documents" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "claim_documents" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "claim_documents" ADD CONSTRAINT "claim_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "claim_documents_organizationId_idx" ON "claim_documents"("organizationId");

ALTER TABLE "customer_documents" ADD COLUMN "organizationId" TEXT;
UPDATE "customer_documents" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "customer_documents" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "customer_documents" ADD CONSTRAINT "customer_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "customer_documents_organizationId_idx" ON "customer_documents"("organizationId");

ALTER TABLE "job_documents" ADD COLUMN "organizationId" TEXT;
UPDATE "job_documents" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "job_documents" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "job_documents" ADD CONSTRAINT "job_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "job_documents_organizationId_idx" ON "job_documents"("organizationId");

ALTER TABLE "invoice_documents" ADD COLUMN "organizationId" TEXT;
UPDATE "invoice_documents" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "invoice_documents" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "invoice_documents" ADD CONSTRAINT "invoice_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "invoice_documents_organizationId_idx" ON "invoice_documents"("organizationId");

ALTER TABLE "mv104_forms" ADD COLUMN "organizationId" TEXT;
UPDATE "mv104_forms" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "mv104_forms" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "mv104_forms" ADD CONSTRAINT "mv104_forms_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "mv104_forms_organizationId_idx" ON "mv104_forms"("organizationId");

ALTER TABLE "saved_receipts" ADD COLUMN "organizationId" TEXT;
UPDATE "saved_receipts" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "saved_receipts" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "saved_receipts" ADD CONSTRAINT "saved_receipts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "saved_receipts_organizationId_idx" ON "saved_receipts"("organizationId");

ALTER TABLE "dashboard_notes" ADD COLUMN "organizationId" TEXT;
UPDATE "dashboard_notes" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "dashboard_notes" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "dashboard_notes" ADD CONSTRAINT "dashboard_notes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "dashboard_notes_organizationId_idx" ON "dashboard_notes"("organizationId");

ALTER TABLE "rental_cars" ADD COLUMN "organizationId" TEXT;
UPDATE "rental_cars" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "rental_cars" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "rental_cars" ADD CONSTRAINT "rental_cars_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "rental_cars_organizationId_idx" ON "rental_cars"("organizationId");

ALTER TABLE "rental_agreements" ADD COLUMN "organizationId" TEXT;
UPDATE "rental_agreements" SET "organizationId" = (SELECT "id" FROM "organizations" WHERE "slug" = 'mastercraft-auto-repair-collision');
ALTER TABLE "rental_agreements" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "rental_agreements" ADD CONSTRAINT "rental_agreements_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "rental_agreements_organizationId_idx" ON "rental_agreements"("organizationId");
