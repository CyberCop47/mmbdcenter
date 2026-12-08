ALTER TABLE "User"
    ADD COLUMN "activationCodeEncrypted" TEXT,
    ADD COLUMN "isDisabled" BOOLEAN NOT NULL DEFAULT false;
