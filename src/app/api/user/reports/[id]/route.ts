import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (user.role !== "ADMIN" && !user.membershipActive) {
    return errorResponse("An active membership is required", 403);
  }

  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return errorResponse("Invalid report ID", 400);
  }

  const result = await prisma.$transaction(async (transaction) => {
    const report = await transaction.vehicleReport.findFirst({
      where: { id, reporterId: user.id },
      include: {
        vehicle: {
          select: {
            id: true,
            uid: true,
            brand: true,
            model: true,
            ownerId: true,
          },
        },
      },
    });
    if (!report) {
      return {
        kind: "error" as const,
        error: "Report not found",
        status: 404,
      };
    }
    if (report.status !== "PENDING") {
      return {
        kind: "error" as const,
        error: "Only pending reports can be withdrawn",
        status: 409,
      };
    }

    const updated = await transaction.vehicleReport.updateMany({
      where: { id, reporterId: user.id, status: "PENDING" },
      data: { status: "WITHDRAWN", resolvedAt: new Date() },
    });
    if (updated.count !== 1) {
      return {
        kind: "error" as const,
        error: "Only pending reports can be withdrawn",
        status: 409,
      };
    }
    await recordVehicleActivity(transaction, {
      type: "REPORT_WITHDRAWN",
      title: "Report withdrawn",
      message: `Report "${report.title}" was withdrawn.`,
      actorId: user.id,
      actorName: user.name?.trim() || user.phone,
      ownerId: report.vehicle.ownerId,
      vehicleId: report.vehicle.id,
      vehicleUid: report.vehicle.uid,
      vehicleName: `${report.vehicle.brand} ${report.vehicle.model}`,
    });
    return { kind: "success" as const };
  });
  if (result.kind === "error") {
    return errorResponse(result.error, result.status);
  }

  return NextResponse.json({ success: true });
}
