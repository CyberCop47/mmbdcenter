CREATE TABLE "VehicleActivity" (
    "id" SERIAL NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "actorId" INTEGER,
    "actorName" VARCHAR(120),
    "ownerId" INTEGER,
    "vehicleId" INTEGER,
    "vehicleUid" VARCHAR(36),
    "vehicleName" VARCHAR(200) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VehicleActivity_createdAt_idx"
ON "VehicleActivity"("createdAt");

CREATE INDEX "VehicleActivity_actorId_createdAt_idx"
ON "VehicleActivity"("actorId", "createdAt");

CREATE INDEX "VehicleActivity_ownerId_createdAt_idx"
ON "VehicleActivity"("ownerId", "createdAt");

CREATE INDEX "VehicleActivity_vehicleId_createdAt_idx"
ON "VehicleActivity"("vehicleId", "createdAt");

ALTER TABLE "VehicleActivity"
ADD CONSTRAINT "VehicleActivity_actorId_fkey"
FOREIGN KEY ("actorId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VehicleActivity"
ADD CONSTRAINT "VehicleActivity_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VehicleActivity"
ADD CONSTRAINT "VehicleActivity_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "VehicleActivity" (
    "type", "title", "message", "actorId", "actorName", "ownerId",
    "vehicleId", "vehicleUid", "vehicleName", "createdAt"
)
SELECT
    'VEHICLE_ADDED',
    'Vehicle listed',
    'Vehicle added to inventory.',
    vehicle."ownerId",
    COALESCE(NULLIF(BTRIM(owner."name"), ''), owner."phone"),
    vehicle."ownerId",
    vehicle."id",
    vehicle."uid",
    CONCAT(vehicle."brand", ' ', vehicle."model"),
    vehicle."createdAt"
FROM "Vehicle" AS vehicle
LEFT JOIN "User" AS owner ON owner."id" = vehicle."ownerId";

INSERT INTO "VehicleActivity" (
    "type", "title", "message", "actorId", "actorName", "ownerId",
    "vehicleId", "vehicleUid", "vehicleName", "createdAt"
)
SELECT
    'VEHICLE_SOLD',
    'Vehicle sold',
    CONCAT('Sale confirmed. Seller: ', COALESCE(NULLIF(BTRIM(seller."name"), ''), seller."phone"), '.'),
    sale."requesterId",
    COALESCE(NULLIF(BTRIM(seller."name"), ''), seller."phone"),
    sale."ownerId",
    vehicle."id",
    vehicle."uid",
    CONCAT(vehicle."brand", ' ', vehicle."model"),
    COALESCE(sale."resolvedAt", sale."createdAt")
FROM "VehicleSale" AS sale
JOIN "Vehicle" AS vehicle ON vehicle."id" = sale."vehicleId"
JOIN "User" AS seller ON seller."id" = sale."requesterId"
WHERE sale."status" = 'CONFIRMED';

INSERT INTO "VehicleActivity" (
    "type", "title", "message", "actorId", "actorName", "ownerId",
    "vehicleId", "vehicleUid", "vehicleName", "createdAt"
)
SELECT
    'REPORT_SUBMITTED',
    'Vehicle reported',
    CONCAT('Report submitted: ', report."title"),
    report."reporterId",
    COALESCE(NULLIF(BTRIM(reporter."name"), ''), reporter."phone"),
    vehicle."ownerId",
    vehicle."id",
    vehicle."uid",
    CONCAT(vehicle."brand", ' ', vehicle."model"),
    report."createdAt"
FROM "VehicleReport" AS report
JOIN "Vehicle" AS vehicle ON vehicle."id" = report."vehicleId"
JOIN "User" AS reporter ON reporter."id" = report."reporterId";

INSERT INTO "VehicleActivity" (
    "type", "title", "message", "actorId", "actorName", "ownerId",
    "vehicleId", "vehicleUid", "vehicleName", "createdAt"
)
SELECT
    CASE
        WHEN report."status" = 'UPHELD' THEN 'REPORT_UPHELD'
        WHEN report."status" = 'DISMISSED' THEN 'REPORT_DISMISSED'
        ELSE 'REPORT_WITHDRAWN'
    END,
    CASE
        WHEN report."status" = 'UPHELD' THEN 'Report upheld'
        WHEN report."status" = 'DISMISSED' THEN 'Report dismissed'
        ELSE 'Report withdrawn'
    END,
    CONCAT('Report "', report."title", '" was ', LOWER(report."status"::text), '.'),
    COALESCE(report."resolvedById", report."reporterId"),
    COALESCE(
        NULLIF(BTRIM(resolver."name"), ''),
        resolver."phone",
        NULLIF(BTRIM(reporter."name"), ''),
        reporter."phone"
    ),
    vehicle."ownerId",
    vehicle."id",
    vehicle."uid",
    CONCAT(vehicle."brand", ' ', vehicle."model"),
    report."resolvedAt"
FROM "VehicleReport" AS report
JOIN "Vehicle" AS vehicle ON vehicle."id" = report."vehicleId"
JOIN "User" AS reporter ON reporter."id" = report."reporterId"
LEFT JOIN "User" AS resolver ON resolver."id" = report."resolvedById"
WHERE report."status" <> 'PENDING'
  AND report."resolvedAt" IS NOT NULL;
