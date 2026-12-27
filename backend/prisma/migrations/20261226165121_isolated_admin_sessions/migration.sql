-- CreateEnum
CREATE TYPE "auth_audience" AS ENUM ('client', 'admin');

-- AlterTable
ALTER TABLE "auth_sessions" ADD COLUMN     "audience" "auth_audience" NOT NULL DEFAULT 'client';
