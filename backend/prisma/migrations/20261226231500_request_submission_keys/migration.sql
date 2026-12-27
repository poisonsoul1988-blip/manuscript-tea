-- AlterTable
ALTER TABLE "customer_requests" ADD COLUMN     "submissionId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "customer_requests_submissionId_key" ON "customer_requests"("submissionId");
