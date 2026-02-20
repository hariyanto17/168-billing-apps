/*
  Warnings:

  - Changed the type of `startTime` on the `Reservations` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "Reservations" ADD COLUMN     "location" TEXT NOT NULL DEFAULT 'vip1',
DROP COLUMN "startTime",
ADD COLUMN     "startTime" INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX "Reservations_startTime_idx" ON "Reservations"("startTime");
