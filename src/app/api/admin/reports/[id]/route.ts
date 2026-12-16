import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/reports/[id]">,
) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  }

  const { id: value } = await context.params;
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: "Invalid report ID" }, { status: 400 });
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
  const status =
    typeof body === "object" &&
    body !== null &&
    "status" in body &&
    (body.status === "DISMISSED" || body.status === "UPHELD")
      ? body.status
      : null;
  if (!status) {
    return NextResponse.json(
      { error: "Choose DISMISSED or UPHELD" },
      { status: 400 },
    );
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const report = await transaction.vehicleReport.findUnique({
        where: { id },
        include: {
          reporter: { select: { id: true } },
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
      if (!report) return { error: "Report not found", statusCode: 404 };
      if (report.status !== "PENDING") {
        return { error: "Report has already been resolved", statusCode: 409 };
      }

      await transaction.vehicleReport.update({
        where: { id },
        data: {
          status,
          resolvedById: admin.id,
          resolvedAt: new Date(),
        },
      });
      if (status === "UPHELD") {
        await transaction.vehicle.update({
          where: { id: report.vehicle.id },
          data: { isRemoved: true },
        });
      }
      await recordVehicleActivity(transaction, {
        type: status === "UPHELD" ? "REPORT_UPHELD" : "REPORT_DISMISSED",
        title: status === "UPHELD" ? "Report upheld" : "Report dismissed",
        message: `Report "${report.title}" was ${status.toLowerCase()}.`,
        actorId: admin.id,
        actorName: admin.name?.trim() || admin.phone,
        ownerId: report.vehicle.ownerId,
        vehicleId: report.vehicle.id,
        vehicleUid: report.vehicle.uid,
        vehicleName: `${report.vehicle.brand} ${report.vehicle.model}`,
      });

      const message =
        status === "UPHELD"
          ? `The report was upheld. ${report.vehicle.brand} ${report.vehicle.model} has been removed from public listings.`
          : `The report was dismissed. ${report.vehicle.brand} ${report.vehicle.model} is visible again.`;
      const recipientIds = new Set([report.reporter.id]);
      if (report.vehicle.ownerId !== null)
        recipientIds.add(report.vehicle.ownerId);
      await transaction.notification.createMany({
        data: [...recipientIds].map((userId) => ({
          userId,
          type: "VEHICLE_REPORT_RESULT",
          title: status === "UPHELD" ? "Report upheld" : "Report dismissed",
          message,
          href: `/vehicles/${report.vehicle.uid}`,
        })),
      });
      return { success: true };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Could not resolve vehicle report", error);
    return NextResponse.json(
      { error: "Could not resolve vehicle report" },
      { status: 500 },
    );
  }
}
