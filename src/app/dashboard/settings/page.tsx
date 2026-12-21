import { redirect } from "next/navigation";
import { Suspense } from "react";
import SiteSettingsPanel from "@/components/dashboard/site-settings-panel";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function WebsiteSettingsPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          compact
          title="Loading website settings"
          message="Checking administrator access…"
        />
      }
    >
      <WebsiteSettingsContent />
    </Suspense>
  );
}

async function WebsiteSettingsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/dashboard");

  return <SiteSettingsPanel userId={user.id} />;
}
