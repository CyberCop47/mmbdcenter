import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to submit a website report", 401);
  if (!user.membershipActive) {
    return errorResponse("An active membership is required", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be valid JSON", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse("Invalid website report", 400);
  }
  const values = body as Record<string, unknown>;
  const title = typeof values.title === "string" ? values.title.trim() : "";
  const description =
    typeof values.description === "string" ? values.description.trim() : "";
  if (title.length < 3 || title.length > 120) {
    return errorResponse("Title must be between 3 and 120 characters", 400);
  }
  if (description.length < 5 || description.length > 2000) {
    return errorResponse(
      "Description must be between 5 and 2000 characters",
      400,
    );
  }

  try {
    const report = await prisma.$transaction(async (transaction) => {
      const created = await transaction.websiteReport.create({
        data: { reporterId: user.id, title, description },
        select: { id: true },
      });
      const admins = await transaction.user.findMany({
        where: { role: "ADMIN", isActivated: true, isDeleted: false },
        select: { id: true },
      });
      if (admins.length > 0) {
        await transaction.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "WEBSITE_REPORT",
            title: "Website issue reported",
            message: title,
            href: "/dashboard/reports",
          })),
        });
      }
      return created;
    });
    return NextResponse.json({ success: true, reportId: report.id });
  } catch (error) {
    console.error("Could not submit website report", error);
    return errorResponse("Could not submit website report", 500);
  }
}
