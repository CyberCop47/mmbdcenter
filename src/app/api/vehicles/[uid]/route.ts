import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import {
  deleteUnusedMediaFiles,
  inspectMediaFiles,
  isMediaUploadedBy,
  MAX_VEHICLE_MEDIA_SIZE,
  MediaValidationError,
} from "@/lib/local-media";
import { permanentlyDeleteVehicle } from "@/lib/permanently-delete-vehicle";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

type VehicleUpdate = {
  brand?: string;
  model?: string;
  color?: string;
  year?: number;
  engineCc?: number;
  auctionGrade?: string;
  chassisNumber?: string;
  price?: number;
  mileage?: number;
  modeId?: number;
  isPublic?: boolean;
  description?: string;
  showroom?: string;
  contactOwner?: "ME" | "OTHER";
  privateOwnerPhone?: string | null;
  ownerId?: number;
  images?: string[];
  originalImages?: string[];
  auctionSheets?: string[];
};

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function validString(value: unknown, maxLength: number) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength
    ? value.trim()
    : null;
}

function validInteger(value: unknown, min: number, max: number) {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

async function getAuthorizedVehicle(uid: string) {
  const user = await getCurrentUser();
  if (!user) return { response: errorResponse("Authentication required", 401) };

  const vehicle = await prisma.vehicle.findUnique({
    where: { uid },
    select: {
      id: true,
      uid: true,
      ownerId: true,
      isPublic: true,
      showroom: true,
      owner: { select: { dealership: true } },
      contactOwner: true,
      privateOwnerPhone: true,
      brand: true,
      model: true,
      engineCc: true,
      modeId: true,
      images: true,
      originalImages: true,
      auctionSheets: true,
      auctionSheetOriginals: true,
      reports: {
        select: { reporterId: true, proofFiles: true },
      },
      isSold: true,
      isRemoved: true,
    },
  });
  if (!vehicle) return { response: errorResponse("Vehicle not found", 404) };
  if (user.role !== "ADMIN" && vehicle.ownerId !== user.id) {
    return { response: errorResponse("You cannot manage this vehicle", 403) };
  }
  if (!user.membershipActive && user.role !== "ADMIN") {
    return { response: errorResponse("An active membership is required", 403) };
  }
  return { user, vehicle };
}

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/vehicles/[uid]">,
) {
  const { uid } = await context.params;
  const access = await getAuthorizedVehicle(uid);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse("Invalid vehicle update", 400);
  }

  const values = body as Record<string, unknown>;
  const data: VehicleUpdate = {};
  const stringFields = [
    ["brand", 80],
    ["model", 100],
    ["color", 60],
    ["auctionGrade", 30],
    ["chassisNumber", 80],
  ] as const;
  for (const [field, maxLength] of stringFields) {
    if (Object.hasOwn(values, field)) {
      const value = validString(values[field], maxLength);
      if (!value) return errorResponse(`${field} is invalid`, 400);
      data[field] = field === "chassisNumber" ? value.toUpperCase() : value;
    }
  }

  const integerFields = [
    ["year", 1950, new Date().getFullYear() + 1],
    ["engineCc", 0, 20_000],
    ["price", 1, 2_000_000_000],
    ["mileage", 0, 2_000_000],
  ] as const;
  for (const [field, min, max] of integerFields) {
    if (Object.hasOwn(values, field)) {
      const value = validInteger(values[field], min, max);
      if (value === null) return errorResponse(`${field} is invalid`, 400);
      data[field] = value;
    }
  }

  if (Object.hasOwn(values, "modeId")) {
    const modeId = validInteger(values.modeId, 1, Number.MAX_SAFE_INTEGER);
    if (modeId === null) {
      return errorResponse("modeId must be a valid vehicle mode", 400);
    }
    const mode = await prisma.vehicleMode.findUnique({
      where: { id: modeId },
      select: { id: true },
    });
    if (!mode) {
      return errorResponse("Select a currently available vehicle mode", 400);
    }
    data.modeId = modeId;
  }
  if (Object.hasOwn(values, "isPublic")) {
    if (typeof values.isPublic !== "boolean") {
      return errorResponse("isPublic must be a boolean", 400);
    }
    data.isPublic = values.isPublic;
  }
  const desiredIsPublic = data.isPublic ?? access.vehicle.isPublic;
  const requestedContactOwner = Object.hasOwn(values, "contactOwner")
    ? values.contactOwner
    : access.vehicle.contactOwner;
  if (requestedContactOwner !== "ME" && requestedContactOwner !== "OTHER") {
    return errorResponse("contactOwner must be ME or OTHER", 400);
  }
  if (desiredIsPublic) {
    data.contactOwner = "ME";
    data.privateOwnerPhone = null;
    if (!access.vehicle.isPublic) {
      const dealership = access.user.dealership.trim();
      if (!dealership || dealership.length > 120) {
        return errorResponse(
          "Your account must have a valid showroom before publishing this vehicle",
          409,
        );
      }
      data.ownerId = access.user.id;
      data.showroom = dealership;
    } else {
      data.showroom =
        access.vehicle.owner?.dealership.trim() || access.vehicle.showroom;
    }
  } else {
    data.contactOwner = requestedContactOwner;
    if (requestedContactOwner === "OTHER") {
      const showroom = validString(
        Object.hasOwn(values, "showroom")
          ? values.showroom
          : access.vehicle.showroom,
        120,
      );
      const phoneValue = Object.hasOwn(values, "privateOwnerPhone")
        ? values.privateOwnerPhone
        : access.vehicle.privateOwnerPhone;
      const phone = typeof phoneValue === "string" ? phoneValue.trim() : "";
      if (
        !showroom ||
        !/^[+\d()\s.-]{7,30}$/.test(phone) ||
        phone.replace(/\D/g, "").length < 7
      ) {
        return errorResponse(
          "Private listings with another owner need a valid showroom and phone number",
          400,
        );
      }
      data.showroom = showroom;
      data.privateOwnerPhone = phone;
    } else {
      const dealership = access.user.dealership.trim();
      if (!dealership || dealership.length > 120) {
        return errorResponse(
          "Your account must have a valid showroom before listing privately",
          409,
        );
      }
      data.showroom = dealership;
      data.privateOwnerPhone = null;
    }
  }
  if (data.price !== undefined || data.mileage !== undefined) {
    const settings = await prisma.siteSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        minPrice: true,
        maxPrice: true,
        minMileage: true,
        maxMileage: true,
      },
    });
    if (
      data.price !== undefined &&
      (data.price < settings.minPrice || data.price > settings.maxPrice)
    ) {
      return errorResponse(
        "Price is outside the configured website range",
        400,
      );
    }
    if (
      data.mileage !== undefined &&
      (data.mileage < settings.minMileage || data.mileage > settings.maxMileage)
    ) {
      return errorResponse(
        "Mileage is outside the configured website range",
        400,
      );
    }
  }
  if (Object.hasOwn(values, "description")) {
    if (
      typeof values.description !== "string" ||
      values.description.trim().length > 2000
    ) {
      return errorResponse("description is invalid", 400);
    }
    data.description = values.description.trim();
  }

  for (const field of ["auctionSheets"] as const) {
    if (!Object.hasOwn(values, field)) continue;
    const paths = values[field];
    const existing = access.vehicle[field];
    if (
      !Array.isArray(paths) ||
      paths.length !== existing.length ||
      !paths.every((path) => typeof path === "string") ||
      new Set(paths).size !== existing.length ||
      paths.some((path) => !existing.includes(path))
    ) {
      return errorResponse(
        `${field} must contain the existing image paths`,
        400,
      );
    }
    data[field] = paths;
  }

  const hasImages = Object.hasOwn(values, "images");
  const hasOriginalImages = Object.hasOwn(values, "originalImages");
  if (hasImages !== hasOriginalImages) {
    return errorResponse(
      "images and originalImages must be provided together",
      400,
    );
  }
  if (hasImages) {
    const images = values.images;
    const originalImages = values.originalImages;
    if (
      !Array.isArray(images) ||
      !Array.isArray(originalImages) ||
      images.length === 0 ||
      images.length > 20 ||
      originalImages.length !== images.length ||
      !images.every((image) => typeof image === "string") ||
      !originalImages.every((image) => typeof image === "string") ||
      new Set(images).size !== images.length
    ) {
      return errorResponse("Keep between 1 and 20 unique vehicle images", 400);
    }

    const existingOriginals = new Map(
      access.vehicle.images.map((image, index) => [
        image,
        access.vehicle.originalImages[index] ?? image,
      ]),
    );
    const newMediaUrls = new Set<string>();
    const validPairs = images.every((image, index) => {
      const originalImage = originalImages[index];
      if (typeof image !== "string" || typeof originalImage !== "string") {
        return false;
      }
      if (existingOriginals.get(image) === originalImage) return true;
      const isOwnedPair =
        isMediaUploadedBy(image, access.user.id) &&
        isMediaUploadedBy(originalImage, access.user.id);
      if (isOwnedPair) {
        newMediaUrls.add(image);
        newMediaUrls.add(originalImage);
      }
      return isOwnedPair;
    });
    if (!validPairs) {
      return errorResponse(
        "Vehicle images must be existing photos or uploads from your account",
        400,
      );
    }
    try {
      const metadata = await inspectMediaFiles([...newMediaUrls]);
      if (
        metadata.reduce((total, image) => total + image.size, 0) >
        MAX_VEHICLE_MEDIA_SIZE
      ) {
        return errorResponse(
          "New vehicle photos together must be under 100 MB",
          413,
        );
      }
    } catch (error) {
      console.error("Could not verify uploaded vehicle images", error);
      return errorResponse(
        error instanceof Error
          ? error.message
          : "Could not verify uploaded vehicle images",
        error instanceof MediaValidationError ? 400 : 500,
      );
    }
    data.images = images;
    data.originalImages = originalImages;
  }

  if (Object.keys(data).length === 0) {
    return errorResponse("No valid vehicle fields were provided", 400);
  }
  if (access.vehicle.isSold || access.vehicle.isRemoved) {
    return errorResponse("Archived vehicles cannot be edited", 409);
  }

  try {
    const previouslyReferencedImages = [
      ...new Set([...access.vehicle.images, ...access.vehicle.originalImages]),
    ];
    const updated = await prisma.$transaction(async (transaction) => {
      const updatedVehicle = await transaction.vehicle.update({
        where: { uid },
        data,
        select: {
          id: true,
          uid: true,
          brand: true,
          model: true,
          ownerId: true,
          images: true,
          originalImages: true,
          auctionSheets: true,
        },
      });
      await recordVehicleActivity(transaction, {
        type: "VEHICLE_EDITED",
        title: "Vehicle updated",
        message: "Vehicle listing details were edited.",
        actorId: access.user.id,
        actorName: access.user.name?.trim() || access.user.phone,
        ownerId: updatedVehicle.ownerId,
        vehicleId: updatedVehicle.id,
        vehicleUid: updatedVehicle.uid,
        vehicleName: `${updatedVehicle.brand} ${updatedVehicle.model}`,
      });
      return updatedVehicle;
    });
    const retainedImages = new Set([
      ...updated.images,
      ...updated.originalImages,
    ]);
    const removedImages = previouslyReferencedImages.filter(
      (image) => !retainedImages.has(image),
    );
    let cleanupWarning: string | undefined;
    try {
      await deleteUnusedMediaFiles(removedImages);
    } catch (cleanupError) {
      console.error("Could not clean up removed vehicle images", cleanupError);
      cleanupWarning = "Some removed photos could not be deleted from storage.";
    }
    return NextResponse.json({
      success: true,
      vehicle: updated,
      ...(cleanupWarning ? { cleanupWarning } : {}),
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse(
        "A vehicle with this chassis number already exists",
        409,
      );
    }
    console.error("Could not update vehicle", error);
    return errorResponse("Could not update vehicle", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/vehicles/[uid]">,
) {
  const { uid } = await context.params;
  const access = await getAuthorizedVehicle(uid);
  if ("response" in access) return access.response;

  try {
    const result = await permanentlyDeleteVehicle(uid);
    if (!result.deleted) {
      return errorResponse("Vehicle no longer exists", 404);
    }
    return NextResponse.json({
      success: true,
      permanentlyDeleted: true,
      ...(result.cleanupWarning
        ? {
            cleanupWarning:
              "Vehicle deleted, but some stored images could not be removed.",
          }
        : {}),
    });
  } catch (error) {
    console.error("Could not permanently delete vehicle", error);
    return errorResponse("Could not permanently delete vehicle", 500);
  }
}
