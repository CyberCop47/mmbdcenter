import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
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
  isHybrid?: boolean;
  isElectric?: boolean;
  isPublic?: boolean;
  description?: string;
  showroom?: string;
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
      brand: true,
      model: true,
      engineCc: true,
      isElectric: true,
      isHybrid: true,
      images: true,
      originalImages: true,
      auctionSheets: true,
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
    ["showroom", 120],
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

  if (Object.hasOwn(values, "isHybrid")) {
    if (typeof values.isHybrid !== "boolean") {
      return errorResponse("isHybrid must be a boolean", 400);
    }
    data.isHybrid = values.isHybrid;
  }
  if (Object.hasOwn(values, "isElectric")) {
    if (typeof values.isElectric !== "boolean") {
      return errorResponse("isElectric must be a boolean", 400);
    }
    data.isElectric = values.isElectric;
  }
  if (Object.hasOwn(values, "isPublic")) {
    if (typeof values.isPublic !== "boolean") {
      return errorResponse("isPublic must be a boolean", 400);
    }
    data.isPublic = values.isPublic;
  }
  if (
    (data.engineCc ?? access.vehicle.engineCc) === 0 &&
    !(data.isElectric ?? access.vehicle.isElectric)
  ) {
    return errorResponse(
      "Engine capacity can be zero only for electric vehicles",
      400,
    );
  }
  if (
    (data.isHybrid ?? access.vehicle.isHybrid) &&
    (data.isElectric ?? access.vehicle.isElectric)
  ) {
    return errorResponse(
      "A vehicle cannot be both hybrid and fully electric",
      400,
    );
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

  for (const field of ["images", "originalImages", "auctionSheets"] as const) {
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

  if (Object.keys(data).length === 0) {
    return errorResponse("No valid vehicle fields were provided", 400);
  }
  if (access.vehicle.isSold || access.vehicle.isRemoved) {
    return errorResponse("Archived vehicles cannot be edited", 409);
  }

  try {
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
    return NextResponse.json({ success: true, vehicle: updated });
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
    await prisma.$transaction(async (transaction) => {
      await recordVehicleActivity(transaction, {
        type: "VEHICLE_DELETED",
        title: "Vehicle deleted",
        message: "Vehicle was permanently deleted from the inventory.",
        actorId: access.user.id,
        actorName: access.user.name?.trim() || access.user.phone,
        ownerId: access.vehicle.ownerId,
        vehicleId: access.vehicle.id,
        vehicleUid: access.vehicle.uid,
        vehicleName: `${access.vehicle.brand} ${access.vehicle.model}`,
      });
      await transaction.vehicle.delete({ where: { uid } });
    });
    return NextResponse.json({ success: true, permanentlyDeleted: true });
  } catch (error) {
    console.error("Could not permanently delete vehicle", error);
    return errorResponse("Could not permanently delete vehicle", 500);
  }
}
