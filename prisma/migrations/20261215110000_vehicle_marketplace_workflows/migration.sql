CREATE TYPE "MembershipType" AS ENUM ('NONE', 'MONTHLY', 'PERMANENT');
CREATE TYPE "VehicleReportStatus" AS ENUM ('PENDING', 'DISMISSED', 'UPHELD');
CREATE TYPE "VehicleSaleStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DECLINED');

ALTER TABLE "User"
ADD COLUMN "membershipType" "MembershipType" NOT NULL DEFAULT 'NONE',
ADD COLUMN "membershipExpiresAt" TIMESTAMP(3);

UPDATE "User"
SET "membershipType" = 'PERMANENT'
WHERE "isActivated" = true AND "isDeleted" = false;

ALTER TABLE "Vehicle"
ADD COLUMN "uid" TEXT,
ADD COLUMN "isSold" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isRemoved" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Vehicle"
SET "uid" = gen_random_uuid()::text
WHERE "uid" IS NULL;

ALTER TABLE "Vehicle"
ALTER COLUMN "uid" SET NOT NULL;

CREATE UNIQUE INDEX "Vehicle_uid_key" ON "Vehicle"("uid");

CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "href" VARCHAR(500),
    "dedupeKey" VARCHAR(200),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VehicleReport" (
    "id" SERIAL NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "resolvedById" INTEGER,
    "reason" VARCHAR(1000) NOT NULL,
    "status" "VehicleReportStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "VehicleReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VehicleSale" (
    "id" SERIAL NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "requesterId" INTEGER NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "status" "VehicleSaleStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "VehicleSale_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");
CREATE INDEX "VehicleReport_status_createdAt_idx" ON "VehicleReport"("status", "createdAt");
CREATE INDEX "VehicleReport_reporterId_status_idx" ON "VehicleReport"("reporterId", "status");
CREATE INDEX "VehicleReport_vehicleId_status_idx" ON "VehicleReport"("vehicleId", "status");
CREATE INDEX "VehicleSale_ownerId_status_createdAt_idx" ON "VehicleSale"("ownerId", "status", "createdAt");
CREATE INDEX "VehicleSale_requesterId_createdAt_idx" ON "VehicleSale"("requesterId", "createdAt");

ALTER TABLE "Notification"
ADD CONSTRAINT "Notification_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VehicleReport"
ADD CONSTRAINT "VehicleReport_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "VehicleReport_reporterId_fkey"
FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "VehicleReport_resolvedById_fkey"
FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VehicleSale"
ADD CONSTRAINT "VehicleSale_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "VehicleSale_requesterId_fkey"
FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "VehicleSale_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
