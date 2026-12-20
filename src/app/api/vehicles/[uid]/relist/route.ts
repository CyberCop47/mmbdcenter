import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(
  _request: Request,
  context: RouteContext<"/api/vehicles/[uid]/relist">,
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
      uid: true,
      ownerId: true,
      brand: true,
      model: true,
      isSold: true,
      isRemoved: true,
    },
  });
  if (!vehicle) return errorResponse("Vehicle not found", 404);
  if (user.role !== "ADMIN" && vehicle.ownerId !== user.id) {
    return errorResponse("You cannot manage this vehicle", 403);
  }
  if (vehicle.isRemoved && !vehicle.isSold) {
    if (user.role !== "ADMIN") {
      return errorResponse(
        "Only administrators can restore removed vehicles",
        403,
      );
    }

    try {
      const result = await prisma.$transaction(async (transaction) => {
        const updated = await transaction.vehicle.updateMany({
          where: { id: vehicle.id, isSold: false, isRemoved: true },
          data: { isRemoved: false },
        });
        if (updated.count !== 1) return updated;
        await recordVehicleActivity(transaction, {
          type: "VEHICLE_RELISTED",
          title: "Removed vehicle restored",
          message: "An administrator restored the vehicle to public listings.",
          actorId: user.id,
          actorName: user.name?.trim() || user.phone,
          ownerId: vehicle.ownerId,
          vehicleId: vehicle.id,
          vehicleUid: vehicle.uid,
          vehicleName: `${vehicle.brand} ${vehicle.model}`,
        });
        return updated;
      });
      if (result.count !== 1) {
        return errorResponse("This vehicle can no longer be restored", 409);
      }
      return NextResponse.json({ success: true });
    } catch (error) {
      console.error("Could not restore removed vehicle", error);
      return errorResponse("Could not restore removed vehicle", 500);
    }
  }
  if (!vehicle.isSold || vehicle.isRemoved) {
    return errorResponse("Only archived vehicles can be relisted", 409);
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.vehicle.updateMany({
        where: { id: vehicle.id, isSold: true, isRemoved: false },
        data: { isSold: false, soldAt: null, soldById: null },
      });
      if (updated.count !== 1) return updated;
      await recordVehicleActivity(transaction, {
        type: "VEHICLE_RELISTED",
        title: "Vehicle relisted",
        message: "Sold vehicle was returned to public listings.",
        actorId: user.id,
        actorName: user.name?.trim() || user.phone,
        ownerId: vehicle.ownerId,
        vehicleId: vehicle.id,
        vehicleUid: vehicle.uid,
        vehicleName: `${vehicle.brand} ${vehicle.model}`,
      });
      return updated;
    });
    if (result.count !== 1) {
      return errorResponse("This vehicle can no longer be relisted", 409);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not relist sold vehicle", error);
    return errorResponse("Could not relist sold vehicle", 500);
  }
}
