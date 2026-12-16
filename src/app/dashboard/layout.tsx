import { redirect } from "next/navigation";
import { Suspense } from "react";
import DashboardNavigation from "@/components/dashboard/dashboard-navigation";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading your dashboard"
          message="Checking your account and permissions…"
        />
      }
    >
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}

async function AuthenticatedDashboard({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.membershipActive) redirect("/membership");

  return (
    <main className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:flex-row">
        <DashboardNavigation isAdmin={user.role === "ADMIN"} />
        <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</div>
      </div>
      <Footer />
    </main>
  );
}
