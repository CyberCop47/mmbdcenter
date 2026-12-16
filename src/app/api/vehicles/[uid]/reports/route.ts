import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { getImageExtension } from "@/lib/image-format";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

const MAX_PROOF_FILES = 5;
const MAX_PROOF_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PROOF_TOTAL_SIZE = 40 * 1024 * 1024;

class InvalidProofFileError extends Error {}

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

async function removeUploadedFiles(filePaths: string[]) {
  await Promise.all(
    filePaths.map(async (filePath) => {
      try {
        await unlink(filePath);
      } catch (error) {
        console.error("Could not remove an unused report attachment", error);
      }
    }),
  );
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

  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_PROOF_TOTAL_SIZE + 64_000
  ) {
    return errorResponse(
      "Report attachments exceed the 40 MB upload limit",
      413,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("Request must contain valid form data", 400);
  }
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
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

  const proofEntries = formData.getAll("proofFiles");
  if (proofEntries.some((entry) => !(entry instanceof File))) {
    return errorResponse("Report attachments must be image or PDF files", 400);
  }
  const proofFiles = proofEntries.filter(
    (entry): entry is File =>
      entry instanceof File && (entry.name !== "" || entry.size > 0),
  );
  if (proofFiles.length > MAX_PROOF_FILES) {
    return errorResponse("Upload no more than 5 proof files", 400);
  }
  if (
    proofFiles.some(
      (file) => file.size < 1 || file.size > MAX_PROOF_FILE_SIZE,
    ) ||
    proofFiles.reduce((total, file) => total + file.size, 0) >
      MAX_PROOF_TOTAL_SIZE
  ) {
    return errorResponse(
      "Each proof file must be 10 MB or smaller and all files together under 40 MB",
      413,
    );
  }

  let writtenFiles: string[] = [];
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

    const uploadDirectory = path.join(
      process.cwd(),
      "private_uploads",
      "reports",
    );
    writtenFiles = [];
    await mkdir(uploadDirectory, { recursive: true });
    const proofPaths: string[] = [];
    for (const file of proofFiles) {
      const bytes = Buffer.from(await file.arrayBuffer());
      const extension =
        getImageExtension(bytes) ??
        (bytes.subarray(0, 5).toString("ascii") === "%PDF-" ? "pdf" : null);
      if (!extension) throw new InvalidProofFileError();

      const filename = `${randomUUID()}.${extension}`;
      const filePath = path.join(uploadDirectory, filename);
      await writeFile(filePath, bytes, { flag: "wx" });
      writtenFiles.push(filePath);
      proofPaths.push(filename);
    }

    await prisma.$transaction(async (transaction) => {
      await transaction.vehicleReport.create({
        data: {
          vehicleId: vehicle.id,
          reporterId: user.id,
          title,
          description,
          proofFiles: proofPaths,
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
    await removeUploadedFiles(writtenFiles);
    if (error instanceof InvalidProofFileError) {
      return errorResponse("Proof files must be valid image or PDF files", 400);
    }
    console.error("Could not submit vehicle report", error);
    return errorResponse("Could not submit vehicle report", 500);
  }
}
