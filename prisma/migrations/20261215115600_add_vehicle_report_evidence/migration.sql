ALTER TABLE "VehicleReport"
ADD COLUMN "title" VARCHAR(120),
ADD COLUMN "description" VARCHAR(2000),
ADD COLUMN "proofFiles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "VehicleReport"
SET "title" = 'Vehicle report',
    "description" = "reason";

ALTER TABLE "VehicleReport"
ALTER COLUMN "title" SET NOT NULL,
ALTER COLUMN "description" SET NOT NULL,
DROP COLUMN "reason";
