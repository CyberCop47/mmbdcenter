ALTER TABLE "Vehicle"
ADD COLUMN "showroom" VARCHAR(120);

UPDATE "Vehicle" AS vehicle
SET "showroom" = "User"."dealership"
FROM "User"
WHERE vehicle."ownerId" = "User"."id";

UPDATE "Vehicle"
SET "showroom" = 'Former showroom'
WHERE "showroom" IS NULL;

ALTER TABLE "Vehicle"
ALTER COLUMN "showroom" SET NOT NULL;

ALTER TABLE "Vehicle"
ADD COLUMN "originalImages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "auctionSheets" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "auctionSheetOriginals" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
