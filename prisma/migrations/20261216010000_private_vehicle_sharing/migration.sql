ALTER TABLE "Vehicle"
ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "VehicleShareToken" (
    "id" SERIAL NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleShareToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VehicleShareToken_tokenHash_key"
ON "VehicleShareToken"("tokenHash");

CREATE INDEX "VehicleShareToken_vehicleId_expiresAt_idx"
ON "VehicleShareToken"("vehicleId", "expiresAt");

CREATE INDEX "VehicleShareToken_expiresAt_idx"
ON "VehicleShareToken"("expiresAt");

ALTER TABLE "VehicleShareToken"
ADD CONSTRAINT "VehicleShareToken_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
