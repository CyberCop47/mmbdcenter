import { redirect } from "next/navigation";
import { Suspense } from "react";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function MembershipPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Checking membership"
          message="Loading your account status…"
        />
      }
    >
      <MembershipContent />
    </Suspense>
  );
}

async function MembershipContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.membershipActive) redirect("/");

  return (
    <main className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <p className="text-sm font-medium text-accent">Membership</p>
        <h1 className="mt-2 text-3xl font-semibold">Your access has expired</h1>
        <p className="mt-4 leading-7 text-zinc-400">
          You can still view your notifications. Contact an administrator to
          renew your membership and restore access to the inventory.
        </p>
        {user.membershipExpiresAt && (
          <p className="mt-3 text-sm text-zinc-500">
            Expired on {user.membershipExpiresAt.toLocaleDateString()}.
          </p>
        )}
        <a
          href="/notifications"
          className="mt-6 w-fit rounded-xl border border-zinc-700 px-4 py-2.5 text-sm text-zinc-200 transition hover:border-accent/50 hover:text-accent"
        >
          View notifications
        </a>
      </section>
      <Footer />
    </main>
  );
}
