import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/vehicle-sales/[id]">,
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }
  if (!user.membershipActive) {
    return NextResponse.json(
      { error: "An active membership is required" },
      { status: 403 },
    );
  }

  const { id: idValue } = await context.params;
  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json(
      { error: "Invalid sale request ID" },
      { status: 400 },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 },
    );
  }
  const decision =
    typeof body === "object" &&
    body !== null &&
    "decision" in body &&
    (body.decision === "CONFIRMED" || body.decision === "DECLINED")
      ? body.decision
      : null;
  if (!decision) {
    return NextResponse.json(
      { error: "Choose CONFIRMED or DECLINED" },
      { status: 400 },
    );
  }

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const sale = await transaction.vehicleSale.findUnique({
          where: { id },
          include: {
            vehicle: {
              include: { reports: { select: { status: true } } },
            },
            requester: { select: { id: true, name: true, phone: true } },
          },
        });
        if (!sale) return { error: "Sale request not found", status: 404 };
        if (sale.ownerId !== user.id) {
          return {
            error: "Only the vehicle owner can confirm this sale",
            status: 403,
          };
        }
        if (sale.status !== "PENDING") {
          return {
            error: "Sale request has already been resolved",
            status: 409,
          };
        }

        if (decision === "CONFIRMED") {
          if (
            sale.vehicle.reports.some((report) => report.status === "PENDING")
          ) {
            return {
              error:
                "This vehicle cannot be sold while a report is under review",
              status: 409,
            };
          }
          const vehicleUpdate = await transaction.vehicle.updateMany({
            where: {
              id: sale.vehicleId,
              isSold: false,
              isRemoved: false,
            },
            data: {
              isSold: true,
              soldAt: new Date(),
              soldById: sale.requesterId,
            },
          });
          if (vehicleUpdate.count !== 1) {
            return {
              error: "This vehicle is no longer available for sale",
              status: 409,
            };
          }
        }

        await transaction.vehicleSale.update({
          where: { id },
          data: { status: decision, resolvedAt: new Date() },
        });

        if (decision === "CONFIRMED") {
          const otherRequests = await transaction.vehicleSale.findMany({
            where: {
              vehicleId: sale.vehicleId,
              status: "PENDING",
              id: { not: sale.id },
            },
            select: {
              id: true,
              requesterId: true,
              requester: { select: { name: true, phone: true } },
            },
          });
          if (otherRequests.length > 0) {
            await transaction.vehicleSale.updateMany({
              where: {
                id: { in: otherRequests.map((request) => request.id) },
              },
              data: { status: "DECLINED", resolvedAt: new Date() },
            });
            await transaction.notification.createMany({
              data: otherRequests.map((request) => ({
                userId: request.requesterId,
                type: "SALE_RESULT",
                title: "Sale request closed",
                message: `${sale.vehicle.brand} ${sale.vehicle.model} was confirmed sold to another requester.`,
                href: `/vehicles/${sale.vehicle.uid}`,
              })),
            });
            for (const request of otherRequests) {
              await recordVehicleActivity(transaction, {
                type: "SALE_DECLINED",
                title: "Sale request closed",
                message: "Another sale request was confirmed for this vehicle.",
                actorId: request.requesterId,
                actorName:
                  request.requester.name?.trim() || request.requester.phone,
                ownerId: sale.ownerId,
                vehicleId: sale.vehicleId,
                vehicleUid: sale.vehicle.uid,
                vehicleName: `${sale.vehicle.brand} ${sale.vehicle.model}`,
              });
            }
          }
        }

        await transaction.notification.create({
          data: {
            userId: sale.requesterId,
            type: "SALE_RESULT",
            title:
              decision === "CONFIRMED" ? "Sale confirmed" : "Sale declined",
            message:
              decision === "CONFIRMED"
                ? `${sale.vehicle.brand} ${sale.vehicle.model} was confirmed sold and moved to the archive.`
                : `The owner declined the sale request for ${sale.vehicle.brand} ${sale.vehicle.model}.`,
            href: `/vehicles/${sale.vehicle.uid}`,
          },
        });
        const requesterName =
          sale.requester.name?.trim() || sale.requester.phone;
        const ownerName = user.name?.trim() || user.phone;
        await recordVehicleActivity(transaction, {
          type: decision === "CONFIRMED" ? "VEHICLE_SOLD" : "SALE_DECLINED",
          title: decision === "CONFIRMED" ? "Vehicle sold" : "Sale declined",
          message:
            decision === "CONFIRMED"
              ? `Sale confirmed by ${ownerName}; sold by ${requesterName}.`
              : `${ownerName} declined the sale request from ${requesterName}.`,
          actorId: sale.requester.id,
          actorName: requesterName,
          ownerId: sale.ownerId,
          vehicleId: sale.vehicleId,
          vehicleUid: sale.vehicle.uid,
          vehicleName: `${sale.vehicle.brand} ${sale.vehicle.model}`,
        });
        return { success: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "The sale request changed. Refresh and try again." },
        { status: 409 },
      );
    }
    console.error("Could not resolve vehicle sale request", error);
    return NextResponse.json(
      { error: "Could not resolve vehicle sale request" },
      { status: 500 },
    );
  }
}
