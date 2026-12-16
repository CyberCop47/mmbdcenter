import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const adapter = new PrismaPg({ connectionString });
const PRISMA_SCHEMA_REVISION = "20261216010000-v6";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaSchemaRevision: string | undefined;
};

const cachedPrisma = globalForPrisma.prisma;
export const prisma =
  cachedPrisma &&
  globalForPrisma.prismaSchemaRevision === PRISMA_SCHEMA_REVISION &&
  typeof cachedPrisma.vehicle !== "undefined" &&
  typeof cachedPrisma.vehicleShareToken !== "undefined" &&
  typeof cachedPrisma.vehicleActivity !== "undefined"
    ? cachedPrisma
    : new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaSchemaRevision = PRISMA_SCHEMA_REVISION;
}
