import {
  Activity as ActivityIcon,
  AlertTriangle,
  CarFront,
  CircleDollarSign,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

const dateFormatter = new Intl.DateTimeFormat("en-BD", {
  dateStyle: "medium",
  timeStyle: "short",
});

function getActivityIcon(type: string) {
  switch (type) {
    case "VEHICLE_ADDED":
    case "VEHICLE_RELISTED":
      return CarFront;
    case "VEHICLE_SOLD":
      return CircleDollarSign;
    case "VEHICLE_EDITED":
      return Pencil;
    case "VEHICLE_REMOVED":
    case "VEHICLE_DELETED":
      return Trash2;
    case "REPORT_SUBMITTED":
    case "REPORT_UPHELD":
    case "REPORT_DISMISSED":
    case "REPORT_WITHDRAWN":
      return AlertTriangle;
    default:
      return ActivityIcon;
  }
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          compact
          title="Loading dashboard"
          message="Loading your inventory summary…"
        />
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const inventoryScope = user.role === "ADMIN" ? {} : { ownerId: user.id };
  const activityScope =
    user.role === "ADMIN"
      ? {}
      : { OR: [{ actorId: user.id }, { ownerId: user.id }] };
  const [listedCount, soldCount, recentActivities, recentSales] =
    await Promise.all([
      prisma.vehicle.count({
        where: {
          ...inventoryScope,
          isSold: false,
          isRemoved: false,
          reports: { none: { status: "PENDING" } },
        },
      }),
      prisma.vehicleActivity.count({
        where: { ...activityScope, type: "VEHICLE_SOLD" },
      }),
      prisma.vehicleActivity.findMany({
        where: activityScope,
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          actorName: true,
          actorId: true,
          ownerId: true,
          vehicleId: true,
          vehicleUid: true,
          vehicleName: true,
          createdAt: true,
        },
      }),
      prisma.vehicleActivity.findMany({
        where: { ...activityScope, type: "VEHICLE_SOLD" },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          actorName: true,
          ownerId: true,
          vehicleId: true,
          vehicleUid: true,
          vehicleName: true,
          createdAt: true,
        },
      }),
    ]);

  const metrics = [
    {
      title: "Cars currently listed",
      icon: CarFront,
      value: String(listedCount),
      description: "Active vehicles in this inventory.",
    },
    {
      title: "Cars sold",
      icon: CircleDollarSign,
      value: String(soldCount),
      description: "Confirmed sales recorded.",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <p className="text-sm font-medium text-accent">Overview</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          A quick view of your dealership inventory and activity.
        </p>
      </header>

      <section
        aria-label="Vehicle summary"
        className="grid gap-4 sm:grid-cols-2"
      >
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article
              key={metric.title}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-zinc-300">
                  {metric.title}
                </p>
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
              </div>
              <p className="mt-6 text-3xl font-semibold text-zinc-100">
                {metric.value}
              </p>
              <p className="mt-2 text-xs text-zinc-500">{metric.description}</p>
            </article>
          );
        })}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Sales tracker</h2>
              <p className="mt-1 text-sm text-zinc-400">
                Latest confirmed vehicle sales.
              </p>
            </div>
            <CircleDollarSign
              aria-hidden="true"
              className="size-5 shrink-0 text-accent"
            />
          </div>
          {recentSales.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
              No confirmed sales recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-800">
              {recentSales.map((sale) => (
                <li key={sale.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      {sale.vehicleId !== null &&
                      sale.vehicleUid &&
                      (user.role === "ADMIN" || sale.ownerId === user.id) ? (
                        <Link
                          href={`/vehicles/${sale.vehicleUid}`}
                          className="truncate font-medium text-zinc-100 hover:text-accent"
                        >
                          {sale.vehicleName}
                        </Link>
                      ) : (
                        <p className="truncate font-medium text-zinc-100">
                          {sale.vehicleName}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-zinc-500">
                        Sold by {sale.actorName || "Unknown"}
                      </p>
                    </div>
                    <time
                      dateTime={sale.createdAt.toISOString()}
                      className="shrink-0 text-xs text-zinc-500"
                    >
                      {dateFormatter.format(sale.createdAt)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recent activity</h2>
              <p className="mt-1 text-sm text-zinc-400">
                Listings, sales, removals, edits, and reports.
              </p>
            </div>
            <ActivityIcon
              aria-hidden="true"
              className="size-5 shrink-0 text-accent"
            />
          </div>
          {recentActivities.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
              No activity recorded yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentActivities.map((activity) => {
                const Icon = getActivityIcon(activity.type);
                const canViewVehicle =
                  user.role === "ADMIN" ||
                  activity.ownerId === user.id ||
                  (activity.type.startsWith("REPORT_") &&
                    activity.actorId === user.id);
                return (
                  <li
                    key={activity.id}
                    className="flex gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-3"
                  >
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-accent">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <p className="font-medium text-zinc-200">
                          {activity.title}
                        </p>
                        <time
                          dateTime={activity.createdAt.toISOString()}
                          className="text-xs text-zinc-500"
                        >
                          {dateFormatter.format(activity.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1 text-sm leading-5 text-zinc-400">
                        {activity.message}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {activity.actorName || "System"}
                        {activity.vehicleId !== null &&
                        activity.vehicleUid &&
                        canViewVehicle ? (
                          <>
                            {" · "}
                            <Link
                              href={`/vehicles/${activity.vehicleUid}`}
                              className="hover:text-accent"
                            >
                              {activity.vehicleName}
                            </Link>
                          </>
                        ) : activity.vehicleName ? (
                          <> · {activity.vehicleName}</>
                        ) : null}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
