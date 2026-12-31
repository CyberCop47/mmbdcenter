CREATE TABLE "SiteSettings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "siteName" VARCHAR(80) NOT NULL,
  "logoUrl" VARCHAR(2048),
  "minPrice" INTEGER NOT NULL DEFAULT 0,
  "maxPrice" INTEGER NOT NULL DEFAULT 2000000000,
  "minMileage" INTEGER NOT NULL DEFAULT 0,
  "maxMileage" INTEGER NOT NULL DEFAULT 2000000,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "SiteSettings" ("id", "siteName")
VALUES (1, 'Nitrous Auto');

ALTER TABLE "SiteSettings" ALTER COLUMN "updatedAt" DROP DEFAULT;

CREATE TABLE "VehicleMode" (
  "id" SERIAL NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VehicleMode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VehicleMode_name_key" ON "VehicleMode"("name");

INSERT INTO "VehicleMode" ("name")
VALUES ('Hybrid'), ('Non-hybrid'), ('Electric');

ALTER TABLE "Vehicle" ADD COLUMN "modeId" INTEGER;

UPDATE "Vehicle"
SET "modeId" = (
  SELECT "VehicleMode"."id"
  FROM "VehicleMode"
  WHERE "VehicleMode"."name" = CASE
    WHEN "Vehicle"."isElectric" THEN 'Electric'
    WHEN "Vehicle"."isHybrid" THEN 'Hybrid'
    ELSE 'Non-hybrid'
  END
);

ALTER TABLE "Vehicle" DROP COLUMN "isHybrid";
ALTER TABLE "Vehicle" DROP COLUMN "isElectric";

CREATE INDEX "Vehicle_modeId_idx" ON "Vehicle"("modeId");

ALTER TABLE "Vehicle"
ADD CONSTRAINT "Vehicle_modeId_fkey"
FOREIGN KEY ("modeId") REFERENCES "VehicleMode"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
