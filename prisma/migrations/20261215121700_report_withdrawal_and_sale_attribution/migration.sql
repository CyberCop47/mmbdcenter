ALTER TYPE "VehicleReportStatus" ADD VALUE 'WITHDRAWN';

ALTER TABLE "Vehicle"
ADD COLUMN "soldById" INTEGER;

CREATE INDEX "Vehicle_soldById_idx" ON "Vehicle"("soldById");

UPDATE "Vehicle" AS vehicle
SET "soldById" = sale."requesterId"
FROM (
    SELECT DISTINCT ON ("vehicleId") "vehicleId", "requesterId"
    FROM "VehicleSale"
    WHERE "status" = 'CONFIRMED'
    ORDER BY "vehicleId", "createdAt" DESC, "id" DESC
) AS sale
WHERE vehicle."id" = sale."vehicleId"
  AND vehicle."isSold" = true;

ALTER TABLE "Vehicle"
ADD CONSTRAINT "Vehicle_soldById_fkey"
FOREIGN KEY ("soldById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
