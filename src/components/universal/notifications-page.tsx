"use client";

import { useRef, useState } from "react";

export type NotificationItem = {
  id: number;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export default function NotificationsPage({
  initialNotifications,
}: {
  initialNotifications: NotificationItem[];
}) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [error, setError] = useState("");
  const pendingReads = useRef(new Set<number>());

  async function markAllRead() {
    setError("");
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });
      if (!response.ok) {
        setError("Could not mark notifications as read.");
        return;
      }
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, readAt })),
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  }

  async function markRead(id: number) {
    const notification = notifications.find((item) => item.id === id);
    if (!notification || notification.readAt || pendingReads.current.has(id)) {
      return;
    }

    pendingReads.current.add(id);
    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, readAt } : item)),
    );
    try {
      const response = await fetch(`/api/notifications/${id}`, {
        method: "PATCH",
      });
      if (!response.ok) {
        setNotifications((current) =>
          current.map((item) =>
            item.id === id ? { ...item, readAt: null } : item,
          ),
        );
        setError("Could not mark notification as read.");
        return;
      }
    } catch {
      setNotifications((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: null } : item,
        ),
      );
      setError("Could not reach the server. Please try again.");
    } finally {
      pendingReads.current.delete(id);
    }
  }

  return (
    <section className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-accent">Updates</p>
          <h1 className="mt-1 text-3xl font-semibold">Notifications</h1>
        </div>
        <button
          type="button"
          onClick={() => void markAllRead()}
          className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:border-accent/50 hover:text-accent"
        >
          Mark all as read
        </button>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-950/50 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {notifications.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-400">
          You have no notifications.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={`p-4 sm:p-5 ${notification.readAt ? "" : "bg-accent/5"}`}
            >
              <a
                href={notification.href || "#"}
                onPointerEnter={() => void markRead(notification.id)}
                onFocus={() => void markRead(notification.id)}
                onClick={() => void markRead(notification.id)}
                className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="flex items-center gap-2 font-medium text-zinc-100">
                  {!notification.readAt && (
                    <span className="size-2 rounded-full bg-accent" />
                  )}
                  {notification.title}
                </span>
                <span className="mt-1 block text-sm leading-6 text-zinc-400">
                  {notification.message}
                </span>
                <time className="mt-2 block text-xs text-zinc-500">
                  {new Date(notification.createdAt).toLocaleString()}
                </time>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
