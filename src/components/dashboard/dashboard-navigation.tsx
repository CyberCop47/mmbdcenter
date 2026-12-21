"use client";

import {
  AlertTriangle,
  CarFront,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function DashboardNavigation({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const linkClass = (href: string) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      pathname === href
        ? "bg-accent/10 font-medium text-accent"
        : "text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
    }`;

  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [drawerOpen]);

  function links() {
    return (
      <>
        <Link
          href="/dashboard"
          onClick={() => setDrawerOpen(false)}
          className={linkClass("/dashboard")}
        >
          <LayoutDashboard aria-hidden="true" className="size-4" />
          Dashboard
        </Link>
        <Link
          href="/dashboard/cars"
          onClick={() => setDrawerOpen(false)}
          className={linkClass("/dashboard/cars")}
        >
          <CarFront aria-hidden="true" className="size-4" />
          Manage cars
        </Link>
        {!isAdmin && (
          <Link
            href="/dashboard/reports"
            onClick={() => setDrawerOpen(false)}
            className={linkClass("/dashboard/reports")}
          >
            <AlertTriangle aria-hidden="true" className="size-4" />
            My reports
          </Link>
        )}
        {isAdmin && (
          <div className="pt-5">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Administration
            </p>
            <Link
              href="/dashboard/users"
              onClick={() => setDrawerOpen(false)}
              className={linkClass("/dashboard/users")}
            >
              <Users aria-hidden="true" className="size-4" />
              Manage users
            </Link>
            <Link
              href="/dashboard/reports"
              onClick={() => setDrawerOpen(false)}
              className={linkClass("/dashboard/reports")}
            >
              <AlertTriangle aria-hidden="true" className="size-4" />
              Reports
            </Link>
            <Link
              href="/dashboard/settings"
              onClick={() => setDrawerOpen(false)}
              className={linkClass("/dashboard/settings")}
            >
              <Settings aria-hidden="true" className="size-4" />
              Website settings
            </Link>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="flex items-center border-b border-zinc-800 bg-zinc-900/40 px-4 py-3 lg:hidden">
        <button
          type="button"
          aria-label="Open dashboard navigation"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Menu aria-hidden="true" className="size-5" />
          <span>Dashboard menu</span>
        </button>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close dashboard navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 size-full bg-black/60"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard navigation"
            className="dashboard-drawer-enter relative flex h-full w-[min(20rem,85vw)] flex-col border-r border-zinc-800 bg-zinc-950 p-4 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between border-b border-zinc-800 pb-4">
              <p className="font-semibold text-zinc-100">Navigation</p>
              <button
                type="button"
                aria-label="Close dashboard navigation"
                onClick={() => setDrawerOpen(false)}
                className="flex size-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <nav
              aria-label="Dashboard sections"
              className="space-y-1 overflow-y-auto"
            >
              {links()}
            </nav>
          </aside>
        </div>
      )}

      <aside className="hidden w-full shrink-0 border-b border-zinc-800 bg-zinc-900/40 p-3 lg:block lg:w-60 lg:border-b-0 lg:border-r lg:p-5">
        <nav aria-label="Dashboard sections" className="space-y-1">
          {links()}
        </nav>
      </aside>
    </>
  );
}
