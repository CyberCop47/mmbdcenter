import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { ensureMembershipNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  try {
    await ensureMembershipNotifications(user);
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, readAt: null },
    });
    return NextResponse.json(
      { notifications, unreadCount },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not load in-app notifications", error);
    return NextResponse.json(
      { error: "Could not load notifications" },
      { status: 500 },
    );
  }
}
