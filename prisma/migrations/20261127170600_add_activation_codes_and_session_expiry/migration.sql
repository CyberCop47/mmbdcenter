ALTER TABLE "User"
    ADD COLUMN "activationCodeHash" TEXT,
    ADD COLUMN "activationExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_activationCodeHash_key"
    ON "User"("activationCodeHash");

ALTER TABLE "DeviceSession"
    ADD COLUMN "expiresAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "DeviceSession"
    ALTER COLUMN "expiresAt" DROP DEFAULT;
