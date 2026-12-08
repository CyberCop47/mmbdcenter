import { redirect } from "next/navigation";
import { Suspense } from "react";
import AdminUsersPanel from "@/components/dashboard/admin-users-panel";
import { getCurrentUser } from "@/lib/current-user";

export default function ManageUsersPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-zinc-500">Checking administrator access…</p>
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
