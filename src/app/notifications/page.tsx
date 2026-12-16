import { redirect } from "next/navigation";
import { Suspense } from "react";
import Footer from "@/components/universal/footer";
import Header from "@/components/universal/header";
import LoadingScreen from "@/components/universal/loading-screen";
import NotificationsPage from "@/components/universal/notifications-page";
import { getCurrentUser } from "@/lib/current-user";
import { ensureMembershipNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export default function NotificationsRoute() {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          title="Loading notifications"
          message="Getting your latest updates…"
        />
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await ensureMembershipNotifications(user);

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <main className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-50">
      <Header userName={user.name?.trim() || user.phone} />
      <NotificationsPage
        initialNotifications={notifications.map((notification) => ({
          ...notification,
          createdAt: notification.createdAt.toISOString(),
          readAt: notification.readAt?.toISOString() ?? null,
        }))}
      />
      <Footer />
    </main>
  );
}
