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
  const reports = await prisma.websiteReport.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      reporter: { select: { name: true, phone: true, dealership: true } },
      resolvedBy: { select: { name: true, phone: true } },
    },
  });
  return NextResponse.json({ reports });
}
