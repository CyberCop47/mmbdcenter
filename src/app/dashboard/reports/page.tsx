import { redirect } from "next/navigation";
import { Suspense } from "react";
import MyReportsPanel from "@/components/dashboard/my-reports-panel";
import ReportsPanel from "@/components/dashboard/reports-panel";
import WebsiteReportsPanel from "@/components/dashboard/website-reports-panel";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          compact
          title="Loading reports"
          message="Checking access and loading reports…"
        />
      }
    >
      <ReportsContent />
    </Suspense>
  );
}

async function ReportsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.membershipActive) redirect("/membership");
  return (
    <div className="space-y-12">
      {user.role === "ADMIN" ? <ReportsPanel /> : <MyReportsPanel />}
      <WebsiteReportsPanel isAdmin={user.role === "ADMIN"} />
    </div>
  );
}
