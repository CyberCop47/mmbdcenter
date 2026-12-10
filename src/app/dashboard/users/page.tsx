import { redirect } from "next/navigation";
import { Suspense } from "react";
import AdminUsersPanel from "@/components/dashboard/admin-users-panel";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function ManageUsersPage() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading user management"
          message="Checking administrator access…"
        />
      }
    >
      <AdminOnlyUsersPage />
    </Suspense>
  );
}

async function AdminOnlyUsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/dashboard");

  return <AdminUsersPanel />;
}
