-- Job and invoice numbers repeat across shops; uniqueness is per shop.
DROP INDEX "jobs_jobNumber_key";
CREATE UNIQUE INDEX "jobs_organizationId_jobNumber_key" ON "jobs"("organizationId", "jobNumber");

DROP INDEX "invoices_invoiceNumber_key";
CREATE UNIQUE INDEX "invoices_organizationId_invoiceNumber_key" ON "invoices"("organizationId", "invoiceNumber");

-- Time step of the last accepted authenticator code, so a code cannot be used twice.
ALTER TABLE "users" ADD COLUMN "totpLastStep" INTEGER;
