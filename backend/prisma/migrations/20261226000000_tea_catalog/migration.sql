-- CreateEnum
CREATE TYPE "CatalogKind" AS ENUM ('tea', 'space', 'event');

-- AlterEnum
BEGIN;
CREATE TYPE "user_role_new" AS ENUM ('user', 'support', 'master');
ALTER TABLE "public"."users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "role" TYPE "user_role_new" USING ("role"::text::"user_role_new");
ALTER TYPE "user_role" RENAME TO "user_role_old";
ALTER TYPE "user_role_new" RENAME TO "user_role";
DROP TYPE "public"."user_role_old";
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'user';
COMMIT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "nickname" TEXT,
ADD COLUMN     "telegram" TEXT;

-- CreateTable
CREATE TABLE "catalog_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "kind" "CatalogKind" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "photoId" UUID,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "pricePerGram" DECIMAL(12,4),
    "quantityGrams" INTEGER,
    "pricePerHour" DECIMAL(12,4),
    "pricePerDay" DECIMAL(12,4),
    "participationPrice" DECIMAL(12,4),
    "startsAt" TIMESTAMPTZ(3),
    "capacity" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_photos" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "key" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorites" (
    "userId" UUID NOT NULL,
    "teaId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("userId","teaId")
);

-- CreateIndex
CREATE INDEX "catalog_items_kind_published_startsAt_idx" ON "catalog_items"("kind", "published", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_photos_key_key" ON "catalog_photos"("key");

-- CreateIndex
CREATE UNIQUE INDEX "users_nickname_key" ON "users"("nickname");

-- AddForeignKey
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "catalog_photos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_teaId_fkey" FOREIGN KEY ("teaId") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
