import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import LogoutButton from "@/app/logout-button";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-zinc-950 px-6 py-10 text-zinc-50">
          <p className="text-sm text-zinc-500">Loading your account…</p>
        </main>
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

  return (
    <main className="min-h-screen bg-zinc-950 px-6 py-10 text-zinc-50">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-zinc-500">Signed in as</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              {user.name ?? user.phone}
            </h1>
          </div>
          <LogoutButton />
        </div>
        <p className="mt-2 text-sm text-zinc-500">
          {user.dealership} · <span className="uppercase">{user.role}</span>
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Status
            </p>
            <p className="mt-2 text-lg font-medium text-emerald-400">
              {user.isActivated ? "Active" : "Inactive"}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Phone
            </p>
            <p className="mt-2 text-lg font-medium">{user.phone}</p>
          </div>
        </div>

        <p className="mt-10 text-sm text-zinc-500">
          This is a demo main page. Replace with real dashboard UI later.
        </p>
      </div>
    </main>
  );
}
