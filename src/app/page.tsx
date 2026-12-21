import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import VehicleInventory from "@/components/homepage/vehicle-inventory";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading your inventory"
          message="Getting your account and vehicles ready…"
        />
      }
    >
      <AuthenticatedHome />
    </Suspense>
  );
}

async function AuthenticatedHome() {
  await connection();
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const userId =
    sessionToken && deviceId
      ? await getSessionUserId(sessionToken, deviceId)
      : null;

  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user || !user.isActivated) redirect("/login");
  const membershipActive =
    user.role === "ADMIN" ||
    user.membershipType === "PERMANENT" ||
    (user.membershipType === "MONTHLY" &&
      user.membershipExpiresAt !== null &&
      user.membershipExpiresAt > new Date());
  if (!membershipActive) redirect("/membership");

  const [vehicles, modes, settings] = await Promise.all([
    prisma.vehicle.findMany({
      where: {
        isSold: false,
        isRemoved: false,
        isPublic: true,
        modeId: { not: null },
        reports: { none: { status: "PENDING" } },
      },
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
        auctionSheets: true,
        auctionSheetOriginals: true,
        owner: { select: { id: true, name: true, dealership: true } },
        ownerId: true,
        isPublic: true,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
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
  const listedVehicles = vehicles.map((vehicle, index) => ({
    ...vehicle,
    serialNumber: index + 1,
  }));

  return (
    <main className="flex min-h-dvh w-full flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 p-4 sm:p-6 lg:p-8">
        <VehicleInventory
          vehicles={listedVehicles}
          modes={modes}
          settings={settings}
        />
      </div>
      <Footer />
    </main>
  );
}
