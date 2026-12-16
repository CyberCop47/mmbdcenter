import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/current-user";
import { getImageExtension } from "@/lib/image-format";
import { prisma } from "@/lib/prisma";
import type { VehicleListing } from "@/lib/vehicle";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

const MAX_VEHICLE_IMAGES = 20;
const MAX_AUCTION_SHEETS = 10;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 100 * 1024 * 1024;

class InvalidVehicleImageError extends Error {}

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isIntegerInRange(value: string, min: number, max: number) {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : null;
}

function getImageIndexes(
  formData: FormData,
  fieldName: string,
  fileCount: number,
  imageCount: number,
) {
  const entries = formData.getAll(fieldName);
  if (entries.length !== fileCount) return null;

  const indexes: number[] = [];
  const seen = new Set<number>();
  for (const entry of entries) {
    if (typeof entry !== "string" || !/^\d+$/.test(entry)) return null;
    const index = Number(entry);
    if (
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index >= imageCount ||
      seen.has(index)
    ) {
      return null;
    }
    indexes.push(index);
    seen.add(index);
  }
  return indexes;
}

function toListing(vehicle: {
  id: number;
  uid: string;
  brand: string;
  model: string;
  color: string;
  year: number;
  engineCc: number;
  auctionGrade: string;
  chassisNumber: string;
  price: number;
  mileage: number;
  isHybrid: boolean;
  isElectric: boolean;
  description: string;
  images: string[];
  originalImages: string[];
  showroom: string;
  auctionSheets: string[];
  auctionSheetOriginals: string[];
  ownerId: number | null;
  isPublic: boolean;
  owner: {
    id: number;
    name: string | null;
    dealership: string;
    phone: string;
  } | null;
}): VehicleListing {
  return {
    id: vehicle.id,
    uid: vehicle.uid,
    brand: vehicle.brand,
    model: vehicle.model,
    color: vehicle.color,
    year: vehicle.year,
    engineCc: vehicle.engineCc,
    auctionGrade: vehicle.auctionGrade,
    chassisNumber: vehicle.chassisNumber,
    price: vehicle.price,
    mileage: vehicle.mileage,
    isHybrid: vehicle.isHybrid,
    isElectric: vehicle.isElectric,
    description: vehicle.description,
    images: vehicle.images,
    originalImages: vehicle.originalImages,
    showroom: vehicle.showroom,
    auctionSheets: vehicle.auctionSheets,
    auctionSheetOriginals: vehicle.auctionSheetOriginals,
    ownerId: vehicle.ownerId,
    isPublic: vehicle.isPublic,
    owner: vehicle.owner,
  };
}

async function saveImageFiles(
  files: File[],
  uploadDirectory: string,
  writtenFiles: string[],
) {
  const imagePaths: string[] = [];

  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const extension = getImageExtension(bytes);
    if (!extension) throw new InvalidVehicleImageError();

    const filename = `${randomUUID()}.${extension}`;
    const filePath = path.join(uploadDirectory, filename);
    await writeFile(filePath, bytes, { flag: "wx" });
    writtenFiles.push(filePath);
    imagePaths.push(`/uploads/vehicles/${filename}`);
  }

  return imagePaths;
}

async function removeUploadedFiles(filePaths: string[]) {
  await Promise.all(
    filePaths.map(async (filePath) => {
      try {
        await unlink(filePath);
      } catch (error) {
        console.error("Could not remove an unused vehicle image", error);
      }
    }),
  );
}

async function findChassisConflict(chassisNumber: string) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { chassisNumber: { equals: chassisNumber, mode: "insensitive" } },
    include: {
      owner: {
        select: { id: true, name: true, dealership: true, phone: true },
      },
    },
  });
  if (!vehicle) return null;
  return toListing(vehicle);
}

function chassisConflict(existingVehicle: VehicleListing) {
  return NextResponse.json(
    {
      error:
        "A car with this same chassis number already exists. If you believe this is the original listing, report it to the admins.",
      existingVehicle,
    },
    { status: 409, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (!user.membershipActive) {
    return errorResponse(
      "An active membership is required to list vehicles",
      403,
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_TOTAL_SIZE + 64_000
  ) {
    return errorResponse("Vehicle images exceed the 100 MB upload limit", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("Request must contain valid form data", 400);
  }

  const brand = String(formData.get("brand") ?? "").trim();
  const model = String(formData.get("model") ?? "").trim();
  const color = String(formData.get("color") ?? "").trim();
  const auctionGrade = String(formData.get("auctionGrade") ?? "").trim();
  const chassisNumber = String(formData.get("chassisNumber") ?? "")
    .trim()
    .toUpperCase();
  const showroom = user.dealership.trim();
  const year = isIntegerInRange(
    String(formData.get("year") ?? ""),
    1950,
    new Date().getFullYear() + 1,
  );
  const engineCc = isIntegerInRange(
    String(formData.get("engineCc") ?? ""),
    0,
    20_000,
  );
  const price = isIntegerInRange(
    String(formData.get("price") ?? ""),
    1,
    2_000_000_000,
  );
  const mileage = isIntegerInRange(
    String(formData.get("mileage") ?? ""),
    0,
    2_000_000,
  );
  const mode = String(formData.get("mode") ?? "");
  const isHybrid =
    mode === "hybrid"
      ? true
      : mode === "nonHybrid" || mode === "electric"
        ? false
        : null;
  const isElectric =
    mode === "electric"
      ? true
      : mode === "hybrid" || mode === "nonHybrid"
        ? false
        : null;
  const description = String(formData.get("description") ?? "").trim();
  const publicValue = String(formData.get("isPublic") ?? "true");
  const isPublic =
    publicValue === "true" ? true : publicValue === "false" ? false : null;

  if (isHybrid && isElectric) {
    return errorResponse(
      "A vehicle cannot be both hybrid and fully electric",
      400,
    );
  }

  if (!showroom || showroom.length > 120) {
    return errorResponse(
      "Your account must have a valid showroom assigned before listing a vehicle",
      409,
    );
  }

  if (
    !brand ||
    brand.length > 80 ||
    !model ||
    model.length > 100 ||
    !color ||
    color.length > 60 ||
    !auctionGrade ||
    auctionGrade.length > 30 ||
    !chassisNumber ||
    chassisNumber.length > 80 ||
    year === null ||
    engineCc === null ||
    (engineCc === 0 && !isElectric) ||
    (isHybrid && isElectric) ||
    price === null ||
    mileage === null ||
    isHybrid === null ||
    isElectric === null ||
    isPublic === null ||
    description.length > 2000
  ) {
    return errorResponse("Complete all vehicle fields with valid values", 400);
  }

  const imageEntries = formData.getAll("images");
  const originalImageEntries = formData.getAll("originalImages");
  const auctionSheetEntries = formData.getAll("auctionSheets");
  const auctionSheetOriginalEntries = formData.getAll("auctionSheetOriginals");
  const imageFiles = imageEntries.filter(
    (entry): entry is File => entry instanceof File,
  );
  const originalImageFiles = originalImageEntries.filter(
    (entry): entry is File => entry instanceof File,
  );
  const auctionSheetFiles = auctionSheetEntries.filter(
    (entry): entry is File => entry instanceof File,
  );
  const auctionSheetOriginalFiles = auctionSheetOriginalEntries.filter(
    (entry): entry is File => entry instanceof File,
  );
  const originalImageIndexes = getImageIndexes(
    formData,
    "originalImageIndexes",
    originalImageFiles.length,
    imageFiles.length,
  );
  const auctionSheetOriginalIndexes = getImageIndexes(
    formData,
    "auctionSheetOriginalIndexes",
    auctionSheetOriginalFiles.length,
    auctionSheetFiles.length,
  );

  if (
    imageFiles.length !== imageEntries.length ||
    imageFiles.length < 1 ||
    imageFiles.length > MAX_VEHICLE_IMAGES ||
    originalImageFiles.length !== originalImageEntries.length ||
    originalImageFiles.length > imageFiles.length ||
    auctionSheetFiles.length !== auctionSheetEntries.length ||
    auctionSheetFiles.length < 1 ||
    auctionSheetFiles.length > MAX_AUCTION_SHEETS ||
    auctionSheetOriginalFiles.length !== auctionSheetOriginalEntries.length ||
    auctionSheetOriginalFiles.length > auctionSheetFiles.length
  ) {
    return errorResponse(
      "Upload 1 to 20 vehicle images and 1 to 10 auction sheet images",
      400,
    );
  }
  if (originalImageIndexes === null || auctionSheetOriginalIndexes === null) {
    return errorResponse(
      "Cropped vehicle and auction sheet images must include their original files",
      400,
    );
  }

  const allImageFiles = [
    ...imageFiles,
    ...originalImageFiles,
    ...auctionSheetFiles,
    ...auctionSheetOriginalFiles,
  ];
  const totalSize = allImageFiles.reduce((sum, file) => sum + file.size, 0);
  if (
    allImageFiles.some((file) => file.size < 1 || file.size > MAX_IMAGE_SIZE) ||
    totalSize > MAX_TOTAL_SIZE
  ) {
    return errorResponse(
      "Each image must be under 10 MB and all uploaded images together under 100 MB",
      413,
    );
  }

  let existingVehicle: VehicleListing | null;
  try {
    existingVehicle = await findChassisConflict(chassisNumber);
  } catch (error) {
    console.error("Could not verify vehicle chassis number", error);
    return errorResponse("Could not verify vehicle chassis number", 500);
  }
  if (existingVehicle) {
    if (
      existingVehicle.isPublic === false &&
      existingVehicle.ownerId !== user.id &&
      user.role !== "ADMIN"
    ) {
      return errorResponse(
        "A vehicle with this chassis number already exists",
        409,
      );
    }
    return chassisConflict(existingVehicle);
  }

  const uploadDirectory = path.join(
    process.cwd(),
    "public",
    "uploads",
    "vehicles",
  );
  const writtenFiles: string[] = [];

  try {
    await mkdir(uploadDirectory, { recursive: true });
    const imagePaths = await saveImageFiles(
      imageFiles,
      uploadDirectory,
      writtenFiles,
    );
    const uploadedOriginalImagePaths = await saveImageFiles(
      originalImageFiles,
      uploadDirectory,
      writtenFiles,
    );
    const originalImagePathsByIndex = new Map<number, string>();
    for (const [fileIndex, imageIndex] of originalImageIndexes.entries()) {
      const originalImagePath = uploadedOriginalImagePaths[fileIndex];
      if (!originalImagePath) {
        throw new Error("Stored original vehicle image path is missing");
      }
      originalImagePathsByIndex.set(imageIndex, originalImagePath);
    }
    const originalImagePaths = imagePaths.map(
      (imagePath, index) => originalImagePathsByIndex.get(index) ?? imagePath,
    );
    const auctionSheetPaths = await saveImageFiles(
      auctionSheetFiles,
      uploadDirectory,
      writtenFiles,
    );
    const uploadedAuctionSheetOriginalPaths = await saveImageFiles(
      auctionSheetOriginalFiles,
      uploadDirectory,
      writtenFiles,
    );
    const auctionSheetOriginalPathsByIndex = new Map<number, string>();
    for (const [
      fileIndex,
      sheetIndex,
    ] of auctionSheetOriginalIndexes.entries()) {
      const originalSheetPath = uploadedAuctionSheetOriginalPaths[fileIndex];
      if (!originalSheetPath) {
        throw new Error("Stored original auction sheet path is missing");
      }
      auctionSheetOriginalPathsByIndex.set(sheetIndex, originalSheetPath);
    }
    const auctionSheetOriginalPaths = auctionSheetPaths.map(
      (sheetPath, index) =>
        auctionSheetOriginalPathsByIndex.get(index) ?? sheetPath,
    );

    const vehicle = await prisma.$transaction(async (transaction) => {
      const createdVehicle = await transaction.vehicle.create({
        data: {
          brand,
          model,
          color,
          year,
          engineCc,
          auctionGrade,
          chassisNumber,
          price,
          mileage,
          isHybrid,
          isElectric,
          description,
          images: imagePaths,
          originalImages: originalImagePaths,
          showroom,
          auctionSheets: auctionSheetPaths,
          auctionSheetOriginals: auctionSheetOriginalPaths,
          ownerId: user.id,
          isPublic,
        },
        include: {
          owner: {
            select: { id: true, name: true, dealership: true, phone: true },
          },
        },
      });
      await recordVehicleActivity(transaction, {
        type: "VEHICLE_ADDED",
        title: "Vehicle listed",
        message: "Vehicle added to inventory.",
        actorId: user.id,
        actorName: user.name?.trim() || user.phone,
        ownerId: createdVehicle.ownerId,
        vehicleId: createdVehicle.id,
        vehicleUid: createdVehicle.uid,
        vehicleName: `${createdVehicle.brand} ${createdVehicle.model}`,
      });
      return createdVehicle;
    });

    return NextResponse.json(
      { vehicle: toListing(vehicle) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    await removeUploadedFiles(writtenFiles);

    if (error instanceof InvalidVehicleImageError) {
      return errorResponse(
        "Upload valid JPEG, PNG, GIF, WebP, BMP, TIFF, AVIF, HEIC, HEIF, ICO, JPEG 2000, or JPEG XL images",
        400,
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      try {
        const duplicate = await findChassisConflict(chassisNumber);
        if (duplicate) {
          if (
            duplicate.isPublic === false &&
            duplicate.ownerId !== user.id &&
            user.role !== "ADMIN"
          ) {
            return errorResponse(
              "A vehicle with this chassis number already exists",
              409,
            );
          }
          return chassisConflict(duplicate);
        }
      } catch (lookupError) {
        console.error(
          "Could not retrieve the existing vehicle after a chassis conflict",
          lookupError,
        );
      }
    }

    console.error("Could not create vehicle listing", error);
    return errorResponse("Could not create vehicle listing", 500);
  }
}
