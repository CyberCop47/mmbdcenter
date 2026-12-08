ALTER TABLE "User"
    RENAME COLUMN "isDisabled" TO "isDeleted";

ALTER TABLE "User"
    ADD COLUMN "deletedAt" TIMESTAMP(3),
    ADD COLUMN "deletionReason" TEXT;

UPDATE "User"
SET
    "deletedAt" = CURRENT_TIMESTAMP,
    "deletionReason" = 'Previously deactivated'
WHERE "isDeleted" = true;

CREATE TABLE "DeletedUserNumber" (
    "id" SERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeletedUserNumber_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeletedUserNumber_phone_key"
    ON "DeletedUserNumber"("phone");
