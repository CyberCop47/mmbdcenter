import { NextResponse } from "next/server";
import { inspectBlob, isOwnedBlobUrl } from "@/lib/blob-storage";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

const MAX_PROOF_FILES = 5;
const MAX_PROOF_TOTAL_SIZE = 40 * 1024 * 1024;

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/vehicles/[uid]/reports">,
) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (!user.membershipActive) {
    return errorResponse(
      "An active membership is required to report vehicles",
      403,
    );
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
    },
  });
  if (!vehicle || vehicle.isSold || vehicle.isRemoved) {
    return errorResponse("Vehicle not found", 404);
  }
  if (
    !vehicle.isPublic &&
    vehicle.ownerId !== user.id &&
    user.role !== "ADMIN"
  ) {
    return errorResponse("Vehicle not found", 404);
  }
  if (vehicle.ownerId === user.id) {
    return errorResponse("You cannot report your own vehicle", 409);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Request must contain valid JSON", 400);
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return errorResponse("Invalid report", 400);
  }

  const values = payload as Record<string, unknown>;
  const title = typeof values.title === "string" ? values.title.trim() : "";
  const description =
    typeof values.description === "string" ? values.description.trim() : "";
  const proofFiles = values.proofFiles;
  if (title.length < 3 || title.length > 120) {
    return errorResponse(
      "Report title must be between 3 and 120 characters",
      400,
    );
  }
  if (description.length < 5 || description.length > 2000) {
    return errorResponse(
      "Report description must be between 5 and 2000 characters",
      400,
    );
  }
  if (
    !Array.isArray(proofFiles) ||
    !proofFiles.every((file) => typeof file === "string") ||
    proofFiles.length > MAX_PROOF_FILES
  ) {
    return errorResponse("Upload no more than 5 image or PDF proof files", 400);
  }
  if (
    !proofFiles.every((url) => isOwnedBlobUrl(url, user.id, "report-evidence"))
  ) {
    return errorResponse("Proof files must be uploaded to your account", 400);
  }

  let totalSize = 0;
  try {
    const metadata = await Promise.all(
      [...new Set(proofFiles)].map((url) =>
        inspectBlob(url, "report-evidence", user.id),
      ),
    );
    totalSize = metadata.reduce((sum, file) => sum + file.size, 0);
  } catch (error) {
    console.error("Could not verify uploaded report evidence", error);
    return errorResponse(
      error instanceof Error ? error.message : "Could not verify proof files",
      400,
    );
  }
  if (totalSize > MAX_PROOF_TOTAL_SIZE) {
    return errorResponse(
      "All report proof files together must be under 40 MB",
      413,
    );
  }

  try {
    const pending = await prisma.vehicleReport.findFirst({
      where: { vehicleId: vehicle.id, reporterId: user.id, status: "PENDING" },
      select: { id: true },
    });
    if (pending) {
      return errorResponse(
        "You already have a pending report for this vehicle",
        409,
      );
    }

    await prisma.$transaction(async (transaction) => {
      await transaction.vehicleReport.create({
        data: {
          vehicleId: vehicle.id,
          reporterId: user.id,
          title,
          description,
          proofFiles,
        },
      });
      await recordVehicleActivity(transaction, {
        type: "REPORT_SUBMITTED",
        title: "Vehicle reported",
        message: `Report submitted: ${title}`,
        actorId: user.id,
        actorName: user.name?.trim() || user.phone,
        ownerId: vehicle.ownerId,
        vehicleId: vehicle.id,
        vehicleUid: uid,
        vehicleName: `${vehicle.brand} ${vehicle.model}`,
      });
      const admins = await transaction.user.findMany({
        where: { role: "ADMIN", isActivated: true, isDeleted: false },
        select: { id: true },
      });
      if (admins.length > 0) {
        await transaction.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "VEHICLE_REPORT",
            title: "Vehicle reported",
            message: `${vehicle.brand} ${vehicle.model} was reported and is hidden pending review.`,
            href: "/dashboard/reports",
          })),
        });
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not submit vehicle report", error);
    return errorResponse("Could not submit vehicle report", 500);
  }
}
