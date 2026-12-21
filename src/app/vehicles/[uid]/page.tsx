import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import VehicleDetailPage from "@/components/homepage/vehicle-detail-page";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export default function VehicleDetailRoute({
  params,
}: PageProps<"/vehicles/[uid]">) {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading vehicle"
          message="Loading listing details and photos…"
        />
      }
    >
      <VehicleDetailContent params={params} />
    </Suspense>
  );
}

async function VehicleDetailContent({
  params,
}: {
  params: Promise<{ uid: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.membershipActive) redirect("/membership");

  const { uid } = await params;
  const vehicle = await prisma.vehicle.findUnique({
    where: { uid },
    include: {
      owner: {
        select: { id: true, name: true, dealership: true, phone: true },
      },
      mode: { select: { id: true, name: true } },
      soldBy: {
        select: { id: true, name: true, dealership: true, phone: true },
      },
      reports: {
        where: { status: "PENDING" },
        select: { reporterId: true },
      },
      saleRequests: {
        where: { status: "PENDING" },
        include: {
          requester: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!vehicle) notFound();

  const canViewHidden =
    user.role === "ADMIN" ||
    vehicle.ownerId === user.id ||
    vehicle.reports.some((report) => report.reporterId === user.id);
  const isPublic =
    vehicle.isPublic &&
    vehicle.modeId !== null &&
    !vehicle.isSold &&
    !vehicle.isRemoved &&
    vehicle.reports.length === 0;
  if (!isPublic && !canViewHidden) notFound();

  const serialNumber = isPublic
    ? (await prisma.vehicle.count({
        where: {
          isSold: false,
          isRemoved: false,
          isPublic: true,
          modeId: { not: null },
          reports: { none: { status: "PENDING" } },
          OR: [
            { createdAt: { lt: vehicle.createdAt } },
            { createdAt: vehicle.createdAt, id: { lt: vehicle.id } },
          ],
        },
      })) + 1
    : null;

  const { reports: _reports, saleRequests, ...listing } = vehicle;
  const vehicleListing = {
    ...listing,
    serialNumber: serialNumber ?? undefined,
    owner: listing.owner,
  };

  return (
    <main className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <VehicleDetailPage
        vehicle={vehicleListing}
        serialNumber={serialNumber}
        currentUserId={user.id}
        isAdmin={user.role === "ADMIN"}
        hasPendingReport={vehicle.reports.length > 0}
        pendingSales={saleRequests.map((sale) => ({
          id: sale.id,
          requester: sale.requester,
          createdAt: sale.createdAt.toISOString(),
        }))}
      />
      <Footer />
    </main>
  );
}
