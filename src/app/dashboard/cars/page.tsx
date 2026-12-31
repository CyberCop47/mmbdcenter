import { redirect } from "next/navigation";
import { Suspense } from "react";
import VehicleManagementPanel from "@/components/dashboard/vehicle-management-panel";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export default function ManageCarsPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          compact
          title="Loading vehicles"
          message="Loading your vehicle inventory…"
        />
      }
    >
      <ManageCarsContent />
    </Suspense>
  );
}

async function ManageCarsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [vehicles, users, modes, settings] = await Promise.all([
    prisma.vehicle.findMany({
      where: user.role === "ADMIN" ? {} : { ownerId: user.id },
      select: {
        id: true,
        uid: true,
        brand: true,
        model: true,
        color: true,
        year: true,
        engineCc: true,
        auctionGrade: true,
        chassisNumber: true,
        price: true,
        mileage: true,
        modeId: true,
        mode: { select: { id: true, name: true } },
        description: true,
        images: true,
        originalImages: true,
        showroom: true,
        contactOwner: true,
        privateOwnerPhone: true,
        auctionSheets: true,
        auctionSheetOriginals: true,
        ownerId: true,
        isSold: true,
        isRemoved: true,
        isPublic: true,
        owner: {
          select: { id: true, name: true, dealership: true, phone: true },
        },
        reports: {
          where: { status: "PENDING" },
          select: { id: true },
        },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    user.role === "ADMIN"
      ? prisma.user.findMany({
          select: { dealership: true },
          orderBy: { dealership: "asc" },
        })
      : Promise.resolve([]),
    prisma.vehicleMode.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.siteSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        minPrice: true,
        maxPrice: true,
        minMileage: true,
        maxMileage: true,
      },
    }),
  ]);
  let nextSerialNumber = 1;
  const listedVehicles = vehicles.map((vehicle) => {
    const isPublic =
      vehicle.isPublic &&
      vehicle.modeId !== null &&
      !vehicle.isSold &&
      !vehicle.isRemoved &&
      vehicle.reports.length === 0;
    const serialNumber = isPublic ? nextSerialNumber++ : undefined;
    const { reports: _reports, ...listing } = vehicle;
    return {
      ...listing,
      serialNumber,
    };
  });
  const showrooms = Array.from(
    new Set([
      ...vehicles.map((vehicle) => vehicle.showroom),
      ...users.map((account) => account.dealership),
    ]),
  )
    .filter((name) => name.trim().length > 0)
    .sort((first, second) => first.localeCompare(second));

  return (
    <VehicleManagementPanel
      initialVehicles={listedVehicles}
      showrooms={showrooms}
      modes={modes}
      ranges={settings}
      isAdmin={user.role === "ADMIN"}
      accountDealership={user.dealership}
    />
  );
}
