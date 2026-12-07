"use client";

import {
  ChevronDown,
  DollarSign,
  Languages,
  LayoutDashboard,
  LogOut,
  Settings,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type HeaderProps = {
  userName: string;
};

export default function Header({ userName }: HeaderProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  async function handleSignOut() {
    setLogoutError("");
    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        const data = await response.json();
        setLogoutError(data.error || "Could not log out");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("Could not reach the server. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    if (!menuOpen) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 flex w-full items-center justify-between border-b border-zinc-800 bg-zinc-900/95 px-4 py-3 backdrop-blur sm:px-6">
      <Link
        href="/"
        aria-label="Nitrous Auto dashboard"
        className="group flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-lg font-black tracking-tight text-zinc-950 transition group-hover:bg-white">
          N
        </span>
        <span className="hidden text-base font-semibold tracking-wide text-zinc-100 sm:block">
          Nitrous Auto
        </span>
      </Link>

      <nav aria-label="User tools" className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          aria-label="Change language"
          title="Change language"
          className="flex size-10 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
        >
          <Languages aria-hidden="true" className="size-5" />
        </button>

        <button
          type="button"
          aria-label="Hide prices"
          title="Hide prices"
          className="group flex size-10 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400 hover:drop-shadow-[0_0_8px_rgba(248,113,113,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          <DollarSign
            aria-hidden="true"
            className="size-5 transition-transform group-hover:scale-110"
          />
        </button>

        <div className="relative ml-1" ref={menuRef}>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex max-w-[min(48vw,16rem)] items-center gap-2 rounded-xl border border-transparent py-1.5 pl-1.5 pr-2 text-sm text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 sm:gap-3 sm:pl-2 sm:pr-3"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-zinc-200">
              <UserRound aria-hidden="true" className="size-[18px]" />
            </span>
            <span className="truncate font-medium">{userName}</span>
            <ChevronDown
              aria-hidden="true"
              className={`size-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <div
            aria-hidden={!menuOpen}
            className={`absolute right-0 top-full mt-2 w-56 origin-top-right rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-xl shadow-black/30 transition-all duration-200 ${
              menuOpen
                ? "visible translate-y-0 scale-100 opacity-100"
                : "invisible -translate-y-2 scale-95 opacity-0"
            }`}
          >
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
            >
              <LayoutDashboard
                aria-hidden="true"
                className="size-4 text-zinc-400"
              />
              Dashboard
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
            >
              <Settings aria-hidden="true" className="size-4 text-zinc-400" />
              Settings
            </button>
            <div className="my-1.5 border-t border-zinc-800" />
            {logoutError && (
              <p
                role="alert"
                className="px-3 py-2 text-xs leading-5 text-red-400"
              >
                {logoutError}
              </p>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={loggingOut}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-300 transition hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-wait disabled:opacity-60"
            >
              <LogOut aria-hidden="true" className="size-4" />
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}
