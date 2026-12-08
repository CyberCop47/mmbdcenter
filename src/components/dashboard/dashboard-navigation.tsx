"use client";

import { CarFront, LayoutDashboard, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function DashboardNavigation({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const linkClass = (href: string) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      pathname === href
        ? "bg-accent/10 font-medium text-accent"
        : "text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
    }`;

  return (
    <aside className="w-full shrink-0 border-b border-zinc-800 bg-zinc-900/40 p-3 lg:w-60 lg:border-b-0 lg:border-r lg:p-5">
      <nav aria-label="Dashboard sections" className="space-y-1">
        <Link href="/dashboard" className={linkClass("/dashboard")}>
          <LayoutDashboard aria-hidden="true" className="size-4" />
          Dashboard
        </Link>
        <Link href="/dashboard/cars" className={linkClass("/dashboard/cars")}>
          <CarFront aria-hidden="true" className="size-4" />
          Manage cars
        </Link>
        {isAdmin && (
          <div className="pt-5">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Administration
            </p>
            <Link
              href="/dashboard/users"
              className={linkClass("/dashboard/users")}
            >
              <Users aria-hidden="true" className="size-4" />
              Manage users
            </Link>
          </div>
        )}
      </nav>
    </aside>
  );
}
