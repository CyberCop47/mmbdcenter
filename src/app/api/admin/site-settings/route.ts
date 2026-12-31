import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (user.role !== "ADMIN") {
    return errorResponse("Administrator access required", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }
  if (!isRecord(body)) {
    return errorResponse("Invalid website settings", 400);
  }

  const data: {
    siteName?: string;
    minPrice?: number;
    maxPrice?: number;
    minMileage?: number;
    maxMileage?: number;
  } = {};
  if (Object.hasOwn(body, "siteName")) {
    if (
      typeof body.siteName !== "string" ||
      !body.siteName.trim() ||
      body.siteName.trim().length > 80
    ) {
      return errorResponse(
        "Website name must be between 1 and 80 characters",
        400,
      );
    }
    data.siteName = body.siteName.trim();
  }
  const bounds = [
    ["minPrice", 0, 2_000_000_000],
    ["maxPrice", 0, 2_000_000_000],
    ["minMileage", 0, 2_000_000],
    ["maxMileage", 0, 2_000_000],
  ] as const;
  for (const [field, min, max] of bounds) {
    if (!Object.hasOwn(body, field)) continue;
    const value = body[field];
    if (
      typeof value !== "number" ||
      !Number.isSafeInteger(value) ||
      value < min ||
      value > max
    ) {
      return errorResponse(`${field} is outside the supported range`, 400);
    }
    data[field] = value;
  }

  if (
    Object.keys(data).some(
      (field) => field.startsWith("min") || field.startsWith("max"),
    )
  ) {
    const current = await prisma.siteSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        minPrice: true,
        maxPrice: true,
        minMileage: true,
        maxMileage: true,
      },
    });
    const ranges = {
      minPrice: data.minPrice ?? current.minPrice,
      maxPrice: data.maxPrice ?? current.maxPrice,
      minMileage: data.minMileage ?? current.minMileage,
      maxMileage: data.maxMileage ?? current.maxMileage,
    };
    if (
      ranges.minPrice >= ranges.maxPrice ||
      ranges.minMileage >= ranges.maxMileage
    ) {
      return errorResponse("Each minimum must be lower than its maximum", 400);
    }
  }

  if (Object.keys(data).length === 0) {
    return errorResponse("No website settings were provided", 400);
  }

  try {
    const settings = await prisma.siteSettings.update({
      where: { id: 1 },
      data,
    });
    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("Could not update website settings", error);
    return errorResponse("Could not update website settings", 500);
  }
}
