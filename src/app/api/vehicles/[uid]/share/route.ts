import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import {
  hashVehicleShareToken,
  VEHICLE_SHARE_LIFETIME_MS,
} from "@/lib/vehicle-share";

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  _request: Request,
  context: RouteContext<"/api/vehicles/[uid]/share">,
) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (user.role !== "ADMIN" && !user.membershipActive) {
    return errorResponse("An active membership is required", 403);
  }

  const { uid } = await context.params;
  const vehicle = await prisma.vehicle.findUnique({
    where: { uid },
    select: {
      id: true,
      ownerId: true,
      isPublic: true,
      isSold: true,
      isRemoved: true,
      reports: {
        where: { status: "PENDING" },
        select: { id: true },
      },
    },
  });
  if (!vehicle) return errorResponse("Vehicle not found", 404);
  if (!vehicle.isPublic) return errorResponse("Vehicle not found", 404);

  const isPubliclyAvailable =
    vehicle.isPublic &&
    !vehicle.isSold &&
    !vehicle.isRemoved &&
    vehicle.reports.length === 0;
  const canShareHidden = user.role === "ADMIN" || vehicle.ownerId === user.id;
  if (!isPubliclyAvailable && !canShareHidden) {
    return errorResponse("Vehicle not found", 404);
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + VEHICLE_SHARE_LIFETIME_MS);
  try {
    await prisma.vehicleShareToken.create({
      data: {
        tokenHash: hashVehicleShareToken(token),
        vehicleId: vehicle.id,
        expiresAt,
      },
    });
  } catch (error) {
    console.error("Could not create vehicle share link", error);
    return errorResponse("Could not create vehicle share link", 500);
  }

  return NextResponse.json(
    { url: `/share/${token}`, expiresAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
