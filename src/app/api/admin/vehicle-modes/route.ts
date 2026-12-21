import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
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
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("name" in body) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 40 ||
    body.name.trim().toLocaleLowerCase() === "unspecified"
  ) {
    return errorResponse("Mode name must be between 1 and 40 characters", 400);
  }

  const name = body.name.trim();
  try {
    const duplicate = await prisma.vehicleMode.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) return errorResponse("That mode already exists", 409);

    const mode = await prisma.vehicleMode.create({
      data: { name },
      select: { id: true, name: true },
    });
    return NextResponse.json({ success: true, mode }, { status: 201 });
  } catch (error) {
    console.error("Could not add vehicle mode", error);
    return errorResponse("Could not add vehicle mode", 500);
  }
}
