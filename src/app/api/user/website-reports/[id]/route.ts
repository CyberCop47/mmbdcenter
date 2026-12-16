import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/user/website-reports/[id]">,
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }
  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: "Invalid report ID" }, { status: 400 });
  }
  const result = await prisma.websiteReport.updateMany({
    where: { id, reporterId: user.id, status: "PENDING" },
    data: { status: "WITHDRAWN", resolvedAt: new Date() },
  });
  if (result.count !== 1) {
    return NextResponse.json(
      { error: "Pending report not found" },
      { status: 404 },
    );
  }
  return NextResponse.json({ success: true });
}
