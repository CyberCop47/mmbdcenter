import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getMediaUrl } from "@/lib/media-url";
import { prisma } from "@/lib/prisma";
import { hashVehicleShareToken } from "@/lib/vehicle-share";

export const metadata: Metadata = {
  title: "Vehicle details",
  robots: { index: false, follow: false },
};

export default function TemporaryVehicleSharePage(
  props: PageProps<"/share/[token]">,
) {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6 sm:py-12">
          <div className="mx-auto h-96 max-w-4xl animate-pulse rounded-3xl border border-outline bg-surface" />
        </main>
      }
    >
      <TemporaryVehicleShareContent params={props.params} />
    </Suspense>
  );
}

async function TemporaryVehicleShareContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();

  const share = await prisma.vehicleShareToken.findUnique({
    where: { tokenHash: hashVehicleShareToken(token) },
    select: {
      expiresAt: true,
      vehicle: {
        select: {
          isPublic: true,
          brand: true,
          model: true,
          color: true,
          year: true,
          engineCc: true,
          mode: { select: { id: true, name: true } },
          mileage: true,
          auctionGrade: true,
          description: true,
          images: true,
        },
      },
    },
  });
  if (!share || share.expiresAt <= new Date() || !share.vehicle.isPublic) {
    notFound();
  }

  const { vehicle } = share;
  const number = new Intl.NumberFormat("en-BD");
  const details = [
    ["Color", vehicle.color],
    ["Year", String(vehicle.year)],
    ["Engine capacity", `${number.format(vehicle.engineCc)} cc`],
    ["Mode", vehicle.mode?.name ?? "UNSPECIFIED"],
    ["Mileage", `${number.format(vehicle.mileage)} km`],
    ["Auction grade", vehicle.auctionGrade],
  ];

  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6 sm:py-12">
      <article className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-outline bg-surface shadow-2xl shadow-black/20">
        <header className="border-b border-outline px-5 py-5 sm:px-8">
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
            {vehicle.brand} {vehicle.model}
          </h1>
        </header>

        {vehicle.images.length > 0 && (
          <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-5">
            {vehicle.images.map((image, index) => (
              <Image
                key={image}
                src={getMediaUrl(image, "display")}
                alt={`${vehicle.brand} ${vehicle.model} photo ${index + 1}`}
                width={1200}
                height={800}
                unoptimized
                className="aspect-[3/2] w-full rounded-xl bg-surface-subtle object-cover"
              />
            ))}
          </div>
        )}

        <section className="space-y-5 px-5 pb-6 sm:px-8 sm:pb-8">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {details.map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-outline bg-surface-raised p-4"
              >
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {vehicle.description && (
            <section className="rounded-xl border border-outline bg-surface-raised p-4">
              <h2 className="text-sm font-semibold">Description</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-secondary">
                {vehicle.description}
              </p>
            </section>
          )}
        </section>
      </article>
    </main>
  );
}
