CREATE TABLE "Vehicle" (
    "id" SERIAL NOT NULL,
    "brand" VARCHAR(80) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "color" VARCHAR(60) NOT NULL,
    "year" INTEGER NOT NULL,
    "engineCc" INTEGER NOT NULL,
    "auctionGrade" VARCHAR(30) NOT NULL,
    "chassisNumber" VARCHAR(80) NOT NULL,
    "price" INTEGER NOT NULL,
    "mileage" INTEGER NOT NULL,
    "isHybrid" BOOLEAN NOT NULL,
    "images" TEXT[] NOT NULL,
    "ownerId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Vehicle_chassisNumber_key" ON "Vehicle"("chassisNumber");
CREATE INDEX "Vehicle_ownerId_idx" ON "Vehicle"("ownerId");
CREATE INDEX "Vehicle_brand_model_idx" ON "Vehicle"("brand", "model");
CREATE INDEX "Vehicle_price_idx" ON "Vehicle"("price");
CREATE INDEX "Vehicle_mileage_idx" ON "Vehicle"("mileage");

ALTER TABLE "Vehicle"
ADD CONSTRAINT "Vehicle_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
