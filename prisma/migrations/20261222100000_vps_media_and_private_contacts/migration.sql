CREATE TYPE "VehicleContactOwner" AS ENUM ('ME', 'OTHER');

ALTER TABLE "Vehicle"
ADD COLUMN "contactOwner" "VehicleContactOwner" NOT NULL DEFAULT 'ME',
ADD COLUMN "privateOwnerPhone" VARCHAR(30);

ALTER TABLE "SiteSettings"
DROP COLUMN "logoUrl";
