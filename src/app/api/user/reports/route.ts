import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (user.role !== "ADMIN" && !user.membershipActive) {
    return errorResponse("An active membership is required", 403);
  }

  const reports = await prisma.vehicleReport.findMany({
    where: { reporterId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      proofFiles: true,
      status: true,
      createdAt: true,
      resolvedAt: true,
      vehicle: {
        select: {
          uid: true,
          brand: true,
          model: true,
          chassisNumber: true,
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
