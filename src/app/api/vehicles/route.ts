import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { inspectBlob, isOwnedBlobUrl } from "@/lib/blob-storage";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import type { VehicleListing } from "@/lib/vehicle";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

const MAX_VEHICLE_IMAGES = 20;
const MAX_AUCTION_SHEETS = 10;
const MAX_TOTAL_SIZE = 100 * 1024 * 1024;

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isIntegerInRange(value: string, min: number, max: number) {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : null;
}

function toListing(vehicle: {
  id: number;
  uid: string;
  brand: string;
  model: string;
  color: string;
  year: number;
  engineCc: number;
  auctionGrade: string;
  chassisNumber: string;
  price: number;
  mileage: number;
  modeId: number | null;
  mode: { id: number; name: string } | null;
  description: string;
  images: string[];
  originalImages: string[];
  showroom: string;
  auctionSheets: string[];
  auctionSheetOriginals: string[];
  ownerId: number | null;
  isPublic: boolean;
  owner: {
    id: number;
    name: string | null;
    dealership: string;
    phone: string;
  } | null;
}): VehicleListing {
  return {
    id: vehicle.id,
    uid: vehicle.uid,
    brand: vehicle.brand,
    model: vehicle.model,
    color: vehicle.color,
    year: vehicle.year,
    engineCc: vehicle.engineCc,
    auctionGrade: vehicle.auctionGrade,
    chassisNumber: vehicle.chassisNumber,
    price: vehicle.price,
    mileage: vehicle.mileage,
    modeId: vehicle.modeId,
    mode: vehicle.mode,
    description: vehicle.description,
    images: vehicle.images,
    originalImages: vehicle.originalImages,
    showroom: vehicle.showroom,
    auctionSheets: vehicle.auctionSheets,
    auctionSheetOriginals: vehicle.auctionSheetOriginals,
    ownerId: vehicle.ownerId,
    isPublic: vehicle.isPublic,
    owner: vehicle.owner,
  };
}

async function findChassisConflict(chassisNumber: string) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { chassisNumber: { equals: chassisNumber, mode: "insensitive" } },
    include: {
      mode: { select: { id: true, name: true } },
      owner: {
        select: { id: true, name: true, dealership: true, phone: true },
      },
    },
  });
  if (!vehicle) return null;
  return toListing(vehicle);
}

function chassisConflict(existingVehicle: VehicleListing) {
  return NextResponse.json(
    {
      error:
        "A car with this same chassis number already exists. If you believe this is the original listing, report it to the admins.",
      existingVehicle,
    },
    { status: 409, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (!user.membershipActive) {
    return errorResponse(
      "An active membership is required to list vehicles",
      403,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Request must contain valid JSON", 400);
  }

  if (typeof payload !== "object" || payload === null) {
    return errorResponse("Request must contain vehicle details", 400);
  }
  const values = payload as Record<string, unknown>;
  const getText = (key: string) => {
    const value = values[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const getUrls = (key: string) => {
    const value = values[key];
    return Array.isArray(value) &&
      value.every((entry) => typeof entry === "string" && entry.length <= 2048)
      ? value
      : null;
  };

  const brand = getText("brand");
  const model = getText("model");
  const color = getText("color");
  const auctionGrade = getText("auctionGrade");
  const chassisNumber = getText("chassisNumber").trim().toUpperCase();
  const showroom = user.dealership.trim();
  const year = isIntegerInRange(
    getText("year"),
    1950,
    new Date().getFullYear() + 1,
  );
  const engineCc = isIntegerInRange(getText("engineCc"), 0, 20_000);
  const price = isIntegerInRange(getText("price"), 1, 2_000_000_000);
  const mileage = isIntegerInRange(getText("mileage"), 0, 2_000_000);
  const modeId = isIntegerInRange(
    getText("modeId"),
    1,
    Number.MAX_SAFE_INTEGER,
  );
  const description = getText("description");
  const publicValue = getText("isPublic") || "true";
  const isPublic =
    publicValue === "true" ? true : publicValue === "false" ? false : null;

  if (!showroom || showroom.length > 120) {
    return errorResponse(
      "Your account must have a valid showroom assigned before listing a vehicle",
      409,
    );
  }

  if (
    !brand ||
    brand.length > 80 ||
    !model ||
    model.length > 100 ||
    !color ||
    color.length > 60 ||
    !auctionGrade ||
    auctionGrade.length > 30 ||
    !chassisNumber ||
    chassisNumber.length > 80 ||
    year === null ||
    engineCc === null ||
    price === null ||
    mileage === null ||
    modeId === null ||
    isPublic === null ||
    description.length > 2000
  ) {
    return errorResponse("Complete all vehicle fields with valid values", 400);
  }

  const [settings, mode] = await Promise.all([
    prisma.siteSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        minPrice: true,
        maxPrice: true,
        minMileage: true,
        maxMileage: true,
      },
    }),
    prisma.vehicleMode.findUnique({
      where: { id: modeId },
      select: { id: true },
    }),
  ]);
  if (!mode)
    return errorResponse("Select a currently available vehicle mode", 400);
  if (price < settings.minPrice || price > settings.maxPrice) {
    return errorResponse("Price is outside the configured website range", 400);
  }
  if (mileage < settings.minMileage || mileage > settings.maxMileage) {
    return errorResponse(
      "Mileage is outside the configured website range",
      400,
    );
  }

  const images = getUrls("images");
  const originalImages = getUrls("originalImages");
  const auctionSheets = getUrls("auctionSheets");
  const auctionSheetOriginals = getUrls("auctionSheetOriginals");

  if (
    !images ||
    images.length < 1 ||
    images.length > MAX_VEHICLE_IMAGES ||
    !originalImages ||
    originalImages.length !== images.length ||
    !auctionSheets ||
    auctionSheets.length < 1 ||
    auctionSheets.length > MAX_AUCTION_SHEETS ||
    !auctionSheetOriginals ||
    auctionSheetOriginals.length !== auctionSheets.length
  ) {
    return errorResponse(
      "Upload 1 to 20 vehicle images and 1 to 10 auction sheet images",
      400,
    );
  }

  const allMediaUrls = [
    ...new Set([
      ...images,
      ...originalImages,
      ...auctionSheets,
      ...auctionSheetOriginals,
    ]),
  ];
  if (
    !allMediaUrls.every((url) => isOwnedBlobUrl(url, user.id, "vehicle-media"))
  ) {
    return errorResponse(
      "Vehicle images must be uploaded to your account",
      400,
    );
  }

  let totalSize = 0;
  try {
    const metadata = await Promise.all(
      allMediaUrls.map((url) => inspectBlob(url, "vehicle-media", user.id)),
    );
    totalSize = metadata.reduce((sum, file) => sum + file.size, 0);
  } catch (error) {
    console.error("Could not verify uploaded vehicle media", error);
    return errorResponse(
      error instanceof Error
        ? error.message
        : "Could not verify uploaded files",
      400,
    );
  }
  if (totalSize > MAX_TOTAL_SIZE) {
    return errorResponse(
      "All uploaded vehicle images together must be under 100 MB",
      413,
    );
  }

  let existingVehicle: VehicleListing | null;
  try {
    existingVehicle = await findChassisConflict(chassisNumber);
  } catch (error) {
    console.error("Could not verify vehicle chassis number", error);
    return errorResponse("Could not verify vehicle chassis number", 500);
  }
  if (existingVehicle) {
    if (
      existingVehicle.isPublic === false &&
      existingVehicle.ownerId !== user.id &&
      user.role !== "ADMIN"
    ) {
      return errorResponse(
        "A vehicle with this chassis number already exists",
        409,
      );
    }
    return chassisConflict(existingVehicle);
  }

  try {
    const vehicle = await prisma.$transaction(async (transaction) => {
      const createdVehicle = await transaction.vehicle.create({
        data: {
          brand,
          model,
          color,
          year,
          engineCc,
          auctionGrade,
          chassisNumber,
          price,
          mileage,
          modeId,
          description,
          images,
          originalImages,
          showroom,
          auctionSheets,
          auctionSheetOriginals,
          ownerId: user.id,
          isPublic,
        },
        include: {
          mode: { select: { id: true, name: true } },
          owner: {
            select: { id: true, name: true, dealership: true, phone: true },
          },
        },
      });
      await recordVehicleActivity(transaction, {
        type: "VEHICLE_ADDED",
        title: "Vehicle listed",
        message: "Vehicle added to inventory.",
        actorId: user.id,
        actorName: user.name?.trim() || user.phone,
        ownerId: createdVehicle.ownerId,
        vehicleId: createdVehicle.id,
        vehicleUid: createdVehicle.uid,
        vehicleName: `${createdVehicle.brand} ${createdVehicle.model}`,
      });
      return createdVehicle;
    });

    return NextResponse.json(
      { vehicle: toListing(vehicle) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      try {
        const duplicate = await findChassisConflict(chassisNumber);
        if (duplicate) {
          if (
            duplicate.isPublic === false &&
            duplicate.ownerId !== user.id &&
            user.role !== "ADMIN"
          ) {
            return errorResponse(
              "A vehicle with this chassis number already exists",
              409,
            );
          }
          return chassisConflict(duplicate);
        }
      } catch (lookupError) {
        console.error(
          "Could not retrieve the existing vehicle after a chassis conflict",
          lookupError,
        );
      }
    }

    console.error("Could not create vehicle listing", error);
    return errorResponse("Could not create vehicle listing", 500);
  }
}
