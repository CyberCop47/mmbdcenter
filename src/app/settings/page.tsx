import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import UserSettingsForm from "@/components/settings/user-settings-form";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import { prisma } from "@/lib/prisma";
import { getSessionIdentity } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading your settings"
          message="Checking your account…"
        />
      }
    >
      <AuthenticatedSettings />
    </Suspense>
  );
}

async function AuthenticatedSettings() {
  await connection();
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const identity =
    sessionToken && deviceId
      ? await getSessionIdentity(sessionToken, deviceId)
      : null;

  if (!identity) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: identity.id },
    select: {
      name: true,
      phone: true,
      isActivated: true,
      isDeleted: true,
      role: true,
      membershipType: true,
      membershipExpiresAt: true,
    },
  });

  if (!user?.isActivated) redirect("/login");
  if (
    user.role !== "ADMIN" &&
    user.membershipType !== "PERMANENT" &&
    (user.membershipType !== "MONTHLY" ||
      !user.membershipExpiresAt ||
      user.membershipExpiresAt <= new Date())
  ) {
    redirect("/membership");
  }

  return (
    <main className="flex min-h-dvh w-full flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Update your name or change your password.
          </p>
        </div>
        <UserSettingsForm initialName={user.name?.trim() ?? ""} />
      </div>
      <Footer />
    </main>
  );
}
