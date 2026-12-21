import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/admin/vehicle-modes/[id]">,
) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (user.role !== "ADMIN") {
    return errorResponse("Administrator access required", 403);
  }

  const { id: idParam } = await context.params;
  const id = Number(idParam);
  if (!Number.isSafeInteger(id) || id < 1) {
    return errorResponse("Invalid vehicle mode", 400);
  }

  try {
    const activeModeCount = await prisma.vehicleMode.count();
    if (activeModeCount <= 1) {
      return errorResponse(
        "At least one vehicle mode must remain available",
        409,
      );
    }
    const mode = await prisma.vehicleMode.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!mode) return errorResponse("Vehicle mode not found", 404);

    const affectedVehicles = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.vehicle.updateMany({
        where: { modeId: id },
        data: { modeId: null },
      });
      await transaction.vehicleMode.delete({ where: { id } });
      return updated.count;
    });
    return NextResponse.json({
      success: true,
      removedMode: mode.name,
      affectedVehicles,
    });
  } catch (error) {
    console.error("Could not remove vehicle mode", error);
    return errorResponse("Could not remove vehicle mode", 500);
  }
}
