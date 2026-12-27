-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('draft', 'processing', 'confirmed', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "customer_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "userId" UUID NOT NULL,
    "kind" "CatalogKind" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'processing',
    "itemId" UUID,
    "name" TEXT NOT NULL DEFAULT '',
    "startsAt" TIMESTAMPTZ(3),
    "endsAt" TIMESTAMPTZ(3),
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "participants" INTEGER,
    "pickup" BOOLEAN NOT NULL DEFAULT false,
    "address" TEXT NOT NULL DEFAULT '',
    "unitPrice" DECIMAL(16,4),
    "total" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "notificationState" TEXT NOT NULL DEFAULT 'none',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "requestId" UUID NOT NULL,
    "teaId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "grams" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,4) NOT NULL,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("requestId","teaId")
);

-- CreateIndex
CREATE INDEX "customer_requests_userId_kind_createdAt_idx" ON "customer_requests"("userId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "customer_requests_itemId_status_startsAt_endsAt_idx" ON "customer_requests"("itemId", "status", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "customer_requests_kind_status_createdAt_idx" ON "customer_requests"("kind", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "customer_requests" ADD CONSTRAINT "customer_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_requests" ADD CONSTRAINT "customer_requests_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "customer_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_teaId_fkey" FOREIGN KEY ("teaId") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
