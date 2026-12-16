CREATE TYPE "WebsiteReportStatus" AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED', 'WITHDRAWN');

ALTER TABLE "Vehicle"
ADD COLUMN "isElectric" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "description" VARCHAR(2000) NOT NULL DEFAULT '';

CREATE TABLE "WebsiteReport" (
    "id" SERIAL NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "resolvedById" INTEGER,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "status" "WebsiteReportStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "WebsiteReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WebsiteReport_status_createdAt_idx"
ON "WebsiteReport"("status", "createdAt");

CREATE INDEX "WebsiteReport_reporterId_status_idx"
ON "WebsiteReport"("reporterId", "status");

ALTER TABLE "WebsiteReport"
ADD CONSTRAINT "WebsiteReport_reporterId_fkey"
FOREIGN KEY ("reporterId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WebsiteReport"
ADD CONSTRAINT "WebsiteReport_resolvedById_fkey"
FOREIGN KEY ("resolvedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
