import { prisma } from "@/lib/prisma";

type NotificationInput = {
  userId: number;
  type: string;
  title: string;
  message: string;
  href?: string | null;
  dedupeKey?: string;
};

export async function createNotification(input: NotificationInput) {
  await prisma.notification.create({ data: input });
}

export async function ensureMembershipNotifications(user: {
  id: number;
  membershipType: "NONE" | "MONTHLY" | "PERMANENT";
  membershipExpiresAt: Date | null;
}) {
  if (user.membershipType !== "MONTHLY" || !user.membershipExpiresAt) return;

  const now = new Date();
  const expiry = user.membershipExpiresAt;
  const reminders = [
    { key: "7-days", days: 7, title: "Membership expires soon" },
    { key: "1-day", days: 1, title: "Membership expires tomorrow" },
  ];
  const notifications = reminders
    .filter(
      ({ days }) =>
        expiry > now &&
        expiry.getTime() <= now.getTime() + days * 24 * 60 * 60 * 1000,
    )
    .map(({ key, title }) => ({
      userId: user.id,
      type: "MEMBERSHIP",
      title,
      message: `Your membership expires ${expiry.toLocaleDateString()}. Contact an administrator to renew.`,
      href: "/membership",
      dedupeKey: `membership:${user.id}:${expiry.getTime()}:${key}`,
    }));

  if (expiry <= now) {
    notifications.push({
      userId: user.id,
      type: "MEMBERSHIP",
      title: "Membership expired",
      message:
        "Your membership has expired. You can still view notifications; contact an administrator to renew access.",
      href: "/membership",
      dedupeKey: `membership:${user.id}:${expiry.getTime()}:expired`,
    });
  }

  if (notifications.length > 0) {
    await prisma.notification.createMany({
      data: notifications,
      skipDuplicates: true,
    });
  }
}
