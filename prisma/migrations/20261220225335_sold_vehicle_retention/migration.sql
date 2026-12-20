ALTER TABLE "Vehicle"
ADD COLUMN "soldAt" TIMESTAMP(3);

CREATE INDEX "Vehicle_isSold_soldAt_idx"
ON "Vehicle"("isSold", "soldAt");

UPDATE "Vehicle"
SET "soldAt" = CURRENT_TIMESTAMP
WHERE "isSold" = true;
