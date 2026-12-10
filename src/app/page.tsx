import { LoaderCircle } from "lucide-react";
import { cookies } from "next/headers";
import Image from "next/image";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import VehicleSearchPanel from "@/components/homepage/vehicle-search-panel";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export default function HomePage() {
  return (
    <Suspense fallback={<HomeLoadingScreen />}>
      <AuthenticatedHome />
    </Suspense>
  );
}

function HomeLoadingScreen() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-400 px-5">
      <output
        aria-live="polite"
        className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-black bg-zinc-300 px-8 py-10 text-center shadow-xl"
      >
        <Image
          alt=""
          aria-hidden="true"
          className="h-10 w-28 object-cover"
          height={40}
          priority
          src="/logo.svg"
          width={112}
        />
        <LoaderCircle
          aria-hidden="true"
          className="mt-8 size-8 animate-spin text-accent motion-reduce:animate-none"
          strokeWidth={2}
        />
        <p className="mt-4 text-base font-semibold text-zinc-950">
          Loading your inventory
        </p>
        <p className="mt-2 text-sm text-zinc-700">
          Getting your account and vehicles ready…
        </p>
      </output>
    </main>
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
    <main className="flex min-h-dvh w-full flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 items-stretch gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(18rem,0.7fr)_minmax(0,2fr)] lg:p-8">
        <VehicleSearchPanel />
        <section
          aria-label="Vehicle listings"
          className="min-h-[28rem] rounded-2xl border border-zinc-800 bg-zinc-900/50 lg:h-[min(75vh,48rem)]"
        />
      </div>
      <Footer />
    </main>
  );
}
