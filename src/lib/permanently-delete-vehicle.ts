import { deleteUnusedBlobUrls } from "@/lib/delete-unused-blobs";
import { prisma } from "@/lib/prisma";
import { recordVehicleActivity } from "@/lib/vehicle-activity";

type DeleteCondition =
  | { kind: "manual" }
  | { kind: "sold-expiry"; soldBefore: Date };

export async function permanentlyDeleteVehicle(
  uid: string,
  condition: DeleteCondition = { kind: "manual" },
) {
  const mediaUrls = await prisma.$transaction(async (transaction) => {
    const vehicle = await transaction.vehicle.findUnique({
      where: { uid },
      include: {
        owner: { select: { phone: true } },
        reports: { select: { status: true, proofFiles: true } },
      },
    });
    if (!vehicle) return null;
    if (
      condition.kind === "sold-expiry" &&
      (!vehicle.isSold ||
        vehicle.isRemoved ||
        !vehicle.soldAt ||
        vehicle.soldAt > condition.soldBefore ||
        vehicle.reports.some((report) => report.status === "PENDING"))
    ) {
      return null;
    }

    const deletion = await transaction.vehicle.deleteMany({
      where:
        condition.kind === "sold-expiry"
          ? {
              id: vehicle.id,
              isSold: true,
              isRemoved: false,
              soldAt: { lte: condition.soldBefore },
              reports: { none: { status: "PENDING" } },
            }
          : { id: vehicle.id },
    });
    if (deletion.count !== 1) return null;

    await transaction.vehicleActivity.deleteMany({
      where: { OR: [{ vehicleId: vehicle.id }, { vehicleUid: vehicle.uid }] },
    });
    await transaction.notification.deleteMany({
      where: { href: { startsWith: `/vehicles/${vehicle.uid}` } },
    });
    await recordVehicleActivity(transaction, {
      type: "VEHICLE_DELETED",
      title: "Vehicle deleted",
      message: `Chassis: ${vehicle.chassisNumber}; Phone: ${vehicle.owner?.phone ?? ""}; Showroom: ${vehicle.showroom}`,
      actorId: null,
      actorName: null,
      ownerId: null,
      vehicleId: null,
      vehicleUid: null,
      vehicleName: `${vehicle.brand} ${vehicle.model}`,
    });

    return [
      ...new Set([
        ...vehicle.images,
        ...vehicle.originalImages,
        ...vehicle.auctionSheets,
        ...vehicle.auctionSheetOriginals,
        ...vehicle.reports.flatMap((report) => report.proofFiles),
      ]),
    ];
  });

  if (!mediaUrls) return { deleted: false, cleanupWarning: false };
  try {
    await deleteUnusedBlobUrls(mediaUrls);
    return { deleted: true, cleanupWarning: false };
  } catch (error) {
    console.error(
      "Could not clean up permanently deleted vehicle media",
      error,
    );
    return { deleted: true, cleanupWarning: true };
  }
}
