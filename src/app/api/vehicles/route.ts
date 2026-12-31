import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import {
  inspectMediaFiles,
  isMediaUploadedBy,
  MAX_VEHICLE_MEDIA_SIZE,
  MediaValidationError,
} from "@/lib/local-media";
import { prisma } from "@/lib/prisma";
import type { VehicleListing } from "@/lib/vehicle";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

const MAX_VEHICLE_IMAGES = 20;
const MAX_AUCTION_SHEETS = 10;

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function fieldError(field: string, message: string, status = 400) {
  return errorResponse(`${field}: ${message}`, status);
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
  contactOwner: "ME" | "OTHER";
  privateOwnerPhone: string | null;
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
    contactOwner: vehicle.contactOwner,
    privateOwnerPhone: vehicle.privateOwnerPhone,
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
  const getMediaFiles = (key: string) => {
    const value = values[key];
    return Array.isArray(value) &&
      value.every((entry) => typeof entry === "string" && entry.length <= 120)
      ? value
      : null;
  };

  const brand = getText("brand");
  const model = getText("model");
  const color = getText("color");
  const auctionGrade = getText("auctionGrade");
  const chassisNumber = getText("chassisNumber").trim().toUpperCase();
  const year = isIntegerInRange(
    getText("year"),
    1950,
    new Date().getFullYear() + 1,
  );
  const engineCc = isIntegerInRange(getText("engineCc"), 0, 20_000);
  const price = isIntegerInRange(getText("price"), 1, 2_000_000_000);
  const mileage = isIntegerInRange(getText("mileage"), 0, 2_000_000);
  const rawModeId = values.modeId;
  const modeId =
    typeof rawModeId === "number"
      ? Number.isSafeInteger(rawModeId) && rawModeId >= 1
        ? rawModeId
        : null
      : isIntegerInRange(getText("modeId"), 1, Number.MAX_SAFE_INTEGER);
  const description = getText("description");
  const publicValue = getText("isPublic") || "true";
  const isPublic =
    publicValue === "true" ? true : publicValue === "false" ? false : null;
  const contactOwner = getText("contactOwner") || "ME";
  const requestedShowroom = getText("showroom");
  const privateOwnerPhone = getText("privateOwnerPhone");
  const showroom =
    isPublic === false && contactOwner === "OTHER"
      ? requestedShowroom
      : user.dealership.trim();

  if (!brand) return fieldError("Brand", "Enter a brand.");
  if (brand.length > 80)
    return fieldError("Brand", "Use no more than 80 characters.");
  if (!model) return fieldError("Model", "Enter a model.");
  if (model.length > 100)
    return fieldError("Model", "Use no more than 100 characters.");
  if (!color) return fieldError("Color", "Enter a color.");
  if (color.length > 60)
    return fieldError("Color", "Use no more than 60 characters.");
  if (!auctionGrade) return fieldError("Auction grade", "Enter a grade.");
  if (auctionGrade.length > 30)
    return fieldError("Auction grade", "Use no more than 30 characters.");
  if (!chassisNumber)
    return fieldError("Chassis number", "Enter a chassis number.");
  if (chassisNumber.length > 80)
    return fieldError("Chassis number", "Use no more than 80 characters.");
  if (year === null) {
    return fieldError(
      "Year",
      `Enter a whole number from 1950 to ${new Date().getFullYear() + 1}.`,
    );
  }
  if (engineCc === null)
    return fieldError(
      "Engine capacity (CC)",
      "Enter a whole number from 0 to 20000.",
    );
  if (price === null)
    return fieldError("Price (BDT)", "Enter a whole number greater than 0.");
  if (mileage === null)
    return fieldError(
      "Mileage (km)",
      "Enter a whole number from 0 to 2000000.",
    );
  if (modeId === null) return fieldError("Mode", "Select a vehicle mode.");
  if (isPublic === null)
    return fieldError("Listing visibility", "Choose public or private.");
  if (contactOwner !== "ME" && contactOwner !== "OTHER")
    return fieldError("Vehicle owner", "Choose Me or Other.");
  if (description.length > 2000)
    return fieldError("Description", "Use no more than 2000 characters.");
  if (!showroom || showroom.length > 120) {
    return errorResponse(
      isPublic || contactOwner === "ME"
        ? "Showroom: Your account must have a valid showroom assigned before listing a vehicle."
        : "Owner’s showroom: Enter a valid showroom name (up to 120 characters).",
      isPublic || contactOwner === "ME" ? 409 : 400,
    );
  }
  if (
    isPublic === false &&
    contactOwner === "OTHER" &&
    (!/^[+\d()\s.-]{7,30}$/.test(privateOwnerPhone) ||
      privateOwnerPhone.replace(/\D/g, "").length < 7)
  ) {
    return errorResponse(
      "Owner’s phone number: Enter a valid phone number with at least 7 digits.",
      400,
    );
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
    return fieldError("Mode", "Select a currently available vehicle mode.");
  if (price < settings.minPrice || price > settings.maxPrice) {
    return fieldError(
      "Price (BDT)",
      `Enter a value from ${settings.minPrice.toLocaleString("en-US")} to ${settings.maxPrice.toLocaleString("en-US")}.`,
    );
  }
  if (mileage < settings.minMileage || mileage > settings.maxMileage) {
    return fieldError(
      "Mileage (km)",
      `Enter a value from ${settings.minMileage.toLocaleString("en-US")} to ${settings.maxMileage.toLocaleString("en-US")}.`,
    );
  }

  const images = getMediaFiles("images");
  const originalImages = getMediaFiles("originalImages");
  const auctionSheets = getMediaFiles("auctionSheets");
  const auctionSheetOriginals = getMediaFiles("auctionSheetOriginals");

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
    if (!images || images.length < 1 || images.length > MAX_VEHICLE_IMAGES) {
      return fieldError("Vehicle photos", "Upload between 1 and 20 images.");
    }
    if (!originalImages || originalImages.length !== images.length) {
      return fieldError(
        "Vehicle photos",
        "The uploaded originals do not match the selected photos.",
      );
    }
    if (
      !auctionSheets ||
      auctionSheets.length < 1 ||
      auctionSheets.length > MAX_AUCTION_SHEETS
    ) {
      return fieldError("Auction sheet", "Upload between 1 and 10 images.");
    }
    return fieldError(
      "Auction sheet",
      "The uploaded originals do not match the selected pages.",
    );
  }

  const allMediaFiles = [
    ...new Set([
      ...images,
      ...originalImages,
      ...auctionSheets,
      ...auctionSheetOriginals,
    ]),
  ];
  if (
    !allMediaFiles.every((filename) => isMediaUploadedBy(filename, user.id))
  ) {
    return fieldError(
      "Vehicle photos or auction sheet",
      "Remove files that were not uploaded to your account and upload them again.",
    );
  }

  let totalSize = 0;
  try {
    const metadata = await inspectMediaFiles(allMediaFiles);
    totalSize = metadata.reduce((sum, file) => sum + file.size, 0);
  } catch (error) {
    console.error("Could not verify uploaded vehicle media", error);
    return errorResponse(
      error instanceof Error
        ? error.message
        : "Could not verify uploaded files",
      error instanceof MediaValidationError ? 400 : 500,
    );
  }
  if (totalSize > MAX_VEHICLE_MEDIA_SIZE) {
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
          contactOwner: isPublic ? "ME" : contactOwner,
          privateOwnerPhone:
            isPublic === false && contactOwner === "OTHER"
              ? privateOwnerPhone
              : null,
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
