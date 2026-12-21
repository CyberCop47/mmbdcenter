import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [settings, modes] = await Promise.all([
      prisma.siteSettings.findUniqueOrThrow({
        where: { id: 1 },
        select: {
          siteName: true,
          logoUrl: true,
          minPrice: true,
          maxPrice: true,
          minMileage: true,
          maxMileage: true,
        },
      }),
      prisma.vehicleMode.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);
    return NextResponse.json({ settings, modes });
  } catch (error) {
    console.error("Could not load website settings", error);
    return NextResponse.json(
      { error: "Could not load website settings" },
      { status: 500 },
    );
  }
}
