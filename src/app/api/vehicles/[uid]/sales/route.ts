import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(
  _request: Request,
  context: RouteContext<"/api/vehicles/[uid]/sales">,
) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (!user.membershipActive) {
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
      brand: true,
      model: true,
      reports: {
        where: { status: "PENDING" },
        select: { id: true },
      },
    },
  });
  if (
    !vehicle ||
    vehicle.isSold ||
    vehicle.isRemoved ||
    !vehicle.isPublic ||
    vehicle.ownerId === null
  ) {
    return errorResponse(
      "Private or archived vehicles cannot be marked as sold",
      409,
    );
  }
  if (
    !vehicle.isPublic &&
    vehicle.ownerId !== user.id &&
    user.role !== "ADMIN"
  ) {
    return errorResponse("Vehicle not found", 404);
  }
  if (vehicle.reports.length > 0) {
    return errorResponse(
      "This vehicle cannot be sold while a report is under review",
      409,
    );
  }
  const ownerId = vehicle.ownerId;

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const currentVehicle = await transaction.vehicle.findUnique({
          where: { id: vehicle.id },
          select: {
            isSold: true,
            isRemoved: true,
            reports: {
              where: { status: "PENDING" },
              select: { id: true },
            },
          },
        });
        if (
          !currentVehicle ||
          currentVehicle.isSold ||
          currentVehicle.isRemoved
        ) {
          return {
            kind: "error" as const,
            error: "This vehicle is no longer available",
            status: 409,
          };
        }
        if (currentVehicle.reports.length > 0) {
          return {
            kind: "error" as const,
            error: "This vehicle cannot be sold while a report is under review",
            status: 409,
          };
        }

        const pendingRequest = await transaction.vehicleSale.findFirst({
          where: {
            vehicleId: vehicle.id,
            requesterId: user.id,
            status: "PENDING",
          },
          select: { id: true },
        });
        if (pendingRequest) {
          return {
            kind: "error" as const,
            error: "You already have a pending sale request",
            status: 409,
          };
        }

        if (ownerId === user.id) {
          const existingRequests = await transaction.vehicleSale.findFirst({
            where: { vehicleId: vehicle.id, status: "PENDING" },
            select: { id: true },
          });
          if (existingRequests) {
            return {
              kind: "error" as const,
              error:
                "Resolve pending sale requests before marking this vehicle sold",
              status: 409,
            };
          }

          const soldAt = new Date();
          await transaction.vehicle.update({
            where: { id: vehicle.id },
            data: { isSold: true, soldAt, soldById: user.id },
          });
          await transaction.vehicleSale.create({
            data: {
              vehicleId: vehicle.id,
              requesterId: user.id,
              ownerId: user.id,
              status: "CONFIRMED",
              resolvedAt: new Date(),
            },
          });
          await transaction.notification.create({
            data: {
              userId: user.id,
              type: "VEHICLE_SOLD",
              title: "Vehicle marked sold",
              message: `${vehicle.brand} ${vehicle.model} has been moved to the archive.`,
              href: `/vehicles/${uid}`,
            },
          });
          await recordVehicleActivity(transaction, {
            type: "VEHICLE_SOLD",
            title: "Vehicle sold",
            message: `Sold directly by ${user.name?.trim() || user.phone}.`,
            actorId: user.id,
            actorName: user.name?.trim() || user.phone,
            ownerId,
            vehicleId: vehicle.id,
            vehicleUid: uid,
            vehicleName: `${vehicle.brand} ${vehicle.model}`,
          });
          return { kind: "success" as const, success: true, direct: true };
        }

        const sale = await transaction.vehicleSale.create({
          data: {
            vehicleId: vehicle.id,
            requesterId: user.id,
            ownerId,
          },
          select: { id: true },
        });
        await transaction.notification.create({
          data: {
            userId: ownerId,
            type: "SALE_CONFIRMATION",
            title: "Sale confirmation requested",
            message: `${user.name || user.phone} says ${vehicle.brand} ${vehicle.model} has been sold. Confirm or decline this request.`,
            href: `/vehicles/${uid}`,
          },
        });
        await recordVehicleActivity(transaction, {
          type: "SALE_REQUESTED",
          title: "Sale confirmation requested",
          message: `${user.name?.trim() || user.phone} requested sale confirmation.`,
          actorId: user.id,
          actorName: user.name?.trim() || user.phone,
          ownerId,
          vehicleId: vehicle.id,
          vehicleUid: uid,
          vehicleName: `${vehicle.brand} ${vehicle.model}`,
        });
        return {
          kind: "success" as const,
          success: true,
          saleId: sale.id,
          direct: false,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    if (result.kind === "error") {
      return errorResponse(result.error, result.status);
    }
    return NextResponse.json(result);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return errorResponse(
        "The vehicle's sale status changed. Refresh and try again.",
        409,
      );
    }
    console.error("Could not create vehicle sale request", error);
    return errorResponse("Could not create vehicle sale request", 500);
  }
}
