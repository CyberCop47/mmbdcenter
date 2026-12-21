"use client";

import {
  Bell,
  ChevronDown,
  DollarSign,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePriceVisibility } from "@/components/universal/price-visibility-provider";
import { useSiteBranding } from "@/components/universal/site-branding-provider";
import { useTheme } from "@/components/universal/theme-provider";

type HeaderProps = {
  userName: string;
};

type HeaderNotification = {
  id: number;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
};

function isHeaderNotification(value: unknown): value is HeaderNotification {
  if (typeof value !== "object" || value === null) return false;
  const notification = value as Record<string, unknown>;
  return (
    typeof notification.id === "number" &&
    typeof notification.title === "string" &&
    typeof notification.message === "string" &&
    (typeof notification.href === "string" || notification.href === null) &&
    (typeof notification.readAt === "string" || notification.readAt === null)
  );
}

export default function Header({ userName }: HeaderProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationError, setNotificationError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const pendingNotificationReads = useRef(new Set<number>());
  const locallyReadNotifications = useRef(new Set<number>());
  const notificationState = useRef<HeaderNotification[]>([]);
  const { pricesVisible, togglePrices } = usePriceVisibility();
  const { theme, setTheme } = useTheme();
  const { siteName, logoUrl } = useSiteBranding();

  const loadNotifications = useCallback(async () => {
    setNotificationError("");
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null) {
        setNotificationError("Could not load notifications.");
        return;
      }
      if (
        !("notifications" in result) ||
        !Array.isArray(result.notifications)
      ) {
        setNotificationError(
          "The server returned an invalid notifications response.",
        );
        return;
      }
      const notificationItems =
        result.notifications.filter(isHeaderNotification);
      let staleLocalReads = 0;
      const mergedNotifications = notificationItems.map((item) => {
        const current = notificationState.current.find(
          (notification) => notification.id === item.id,
        );
        if (item.readAt) {
          locallyReadNotifications.current.delete(item.id);
          return item;
        }
        if (current?.readAt || locallyReadNotifications.current.has(item.id)) {
          staleLocalReads += 1;
          return {
            ...item,
            readAt: current?.readAt ?? new Date().toISOString(),
          };
        }
        return item;
      });
      notificationState.current = mergedNotifications;
      setNotifications(mergedNotifications);
      setUnreadCount(
        "unreadCount" in result && typeof result.unreadCount === "number"
          ? Math.max(0, result.unreadCount - staleLocalReads)
          : 0,
      );
    } catch {
      setNotificationError("Could not reach notifications.");
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markNotificationSeen(notification: HeaderNotification) {
    if (
      notification.readAt ||
      pendingNotificationReads.current.has(notification.id)
    ) {
      return;
    }

    pendingNotificationReads.current.add(notification.id);
    locallyReadNotifications.current.add(notification.id);
    const readAt = new Date().toISOString();
    notificationState.current = notificationState.current.map((item) =>
      item.id === notification.id ? { ...item, readAt } : item,
    );
    setNotifications((current) =>
      current.map((item) =>
        item.id === notification.id ? { ...item, readAt } : item,
      ),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: "PATCH",
      });
      if (!response.ok) {
        locallyReadNotifications.current.delete(notification.id);
        await loadNotifications();
      }
    } catch {
      locallyReadNotifications.current.delete(notification.id);
      await loadNotifications();
    } finally {
      pendingNotificationReads.current.delete(notification.id);
    }
  }

  async function markNotificationRead(notification: HeaderNotification) {
    await markNotificationSeen(notification);
    setNotificationsOpen(false);
    router.push(notification.href || "/notifications");
  }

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
    <header className="sticky top-0 z-30 flex w-full items-center justify-between border-b border-zinc-300 bg-zinc-200 px-4 py-3 backdrop-blur sm:px-6">
      <Link
        href="/"
        aria-label={`${siteName} dashboard`}
        className="group flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Image
          src={logoUrl}
          alt=""
          aria-hidden="true"
          width={112}
          height={40}
          className="h-10 w-28 shrink-0 object-cover"
          unoptimized
          priority
        />
      </Link>

      <nav aria-label="User tools" className="flex items-center gap-1 sm:gap-2">
        <div className="relative">
          <button
            type="button"
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            aria-expanded={notificationsOpen}
            onClick={() => {
              const nextOpen = !notificationsOpen;
              setNotificationsOpen(nextOpen);
              if (nextOpen) void loadNotifications();
            }}
            className="relative flex size-10 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Bell aria-hidden="true" className="size-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>
          {notificationsOpen &&
            createPortal(
              <section className="fixed inset-x-2 top-[4.25rem] z-50 mx-auto max-h-[calc(100dvh-5rem)] w-[calc(100vw-1rem)] max-w-[22rem] overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-xl sm:inset-x-auto sm:right-4">
                <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                  <h2 className="font-semibold text-zinc-100">Notifications</h2>
                  <Link
                    href="/notifications"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-xs text-accent hover:underline"
                  >
                    View all
                  </Link>
                </div>
                {notificationError ? (
                  <p role="alert" className="p-4 text-sm text-red-300">
                    {notificationError}
                  </p>
                ) : notifications.length === 0 ? (
                  <p className="p-4 text-sm text-zinc-400">
                    You are all caught up.
                  </p>
                ) : (
                  <ul className="max-h-[calc(100dvh-10rem)] divide-y divide-zinc-800 overflow-y-auto sm:max-h-96">
                    {notifications.slice(0, 8).map((notification) => (
                      <li key={notification.id}>
                        <button
                          type="button"
                          onPointerEnter={() =>
                            void markNotificationSeen(notification)
                          }
                          onFocus={() =>
                            void markNotificationSeen(notification)
                          }
                          onClick={() =>
                            void markNotificationRead(notification)
                          }
                          className={`w-full px-4 py-3 text-left transition hover:bg-zinc-800 ${
                            notification.readAt ? "" : "bg-accent/5"
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                            {!notification.readAt && (
                              <span className="size-2 shrink-0 rounded-full bg-accent" />
                            )}
                            {notification.title}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-zinc-400">
                            {notification.message}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>,
              document.body,
            )}
        </div>

        <button
          type="button"
          aria-label={pricesVisible ? "Hide prices" : "Show prices"}
          aria-pressed={!pricesVisible}
          title={pricesVisible ? "Hide prices" : "Show prices"}
          onClick={togglePrices}
          className="group flex size-10 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="relative flex size-6 items-center justify-center">
            <DollarSign aria-hidden="true" className="size-5" />
            {!pricesVisible && (
              <EyeOff
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 size-3.5 rounded-full bg-zinc-200 p-0.5 text-zinc-900"
              />
            )}
          </span>
        </button>

        <div className="relative ml-1" ref={menuRef}>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex max-w-[min(48vw,16rem)] items-center gap-2 rounded-xl border border-transparent py-1.5 pl-1.5 pr-2 text-sm text-zinc-200 transition hover:border-accent/30 hover:bg-accent/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:gap-3 sm:pl-2 sm:pr-3"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-300 text-black">
              <UserRound aria-hidden="true" className="size-[18px]" />
            </span>
            <span className="truncate font-medium">{userName}</span>
            <ChevronDown
              aria-hidden="true"
              className={`size-4 shrink-0 text-black transition-transform duration-200 ${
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
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 transition hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <LayoutDashboard
                aria-hidden="true"
                className="size-4 text-black"
              />
              Dashboard
            </Link>
            <Link
              href="/settings"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Settings aria-hidden="true" className="size-4 text-black" />
              Settings
            </Link>
            <div className="px-3 pb-1 pt-3">
              <p className="text-xs font-medium text-zinc-500">Appearance</p>
              <fieldset className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1">
                <legend className="sr-only">Color theme</legend>
                <button
                  type="button"
                  aria-pressed={theme === "light"}
                  onClick={() => setTheme("light")}
                  className={`flex items-center justify-center gap-2 rounded-md px-2 py-2 text-xs transition ${
                    theme === "light"
                      ? "bg-accent text-zinc-950"
                      : "text-zinc-400 hover:bg-zinc-800"
                  }`}
                >
                  <Sun aria-hidden="true" className="size-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                  className={`flex items-center justify-center gap-2 rounded-md px-2 py-2 text-xs transition ${
                    theme === "dark"
                      ? "bg-accent text-zinc-950"
                      : "text-zinc-400 hover:bg-zinc-800"
                  }`}
                >
                  <Moon aria-hidden="true" className="size-3.5" />
                  Dark
                </button>
              </fieldset>
            </div>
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
