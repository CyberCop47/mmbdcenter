import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/admin/website-reports/[id]">,
) {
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
  const id = Number((await context.params).id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ error: "Invalid report ID" }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    (body.status !== "RESOLVED" && body.status !== "DISMISSED")
  ) {
    return NextResponse.json(
      { error: "Invalid report status" },
      { status: 400 },
    );
  }
  const result = await prisma.websiteReport.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: body.status,
      resolvedById: user.id,
      resolvedAt: new Date(),
    },
  });
  if (result.count !== 1) {
    return NextResponse.json(
      { error: "Pending report not found" },
      { status: 404 },
    );
  }
  return NextResponse.json({ success: true });
}
