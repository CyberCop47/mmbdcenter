import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  }

  const reports = await prisma.vehicleReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 500,
    include: {
      reporter: {
        select: { id: true, name: true, phone: true, dealership: true },
      },
      resolvedBy: { select: { name: true, phone: true } },
      vehicle: {
        include: {
          owner: {
            select: { id: true, name: true, phone: true, dealership: true },
          },
        },
      },
    },
  });
  return NextResponse.json(
    {
      reports: reports.map((report) => ({
        ...report,
        proofFiles: report.proofFiles.map((file, index) => {
          const extension = file.split(".").at(-1)?.toLowerCase() || "bin";
          return `proof-${index}.${extension}`;
        }),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
