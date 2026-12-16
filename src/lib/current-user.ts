import { cookies } from "next/headers";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionIdentity } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export async function getCurrentUser() {
  await connection();
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const identity =
    sessionToken && deviceId
      ? await getSessionIdentity(sessionToken, deviceId)
      : null;

  if (!identity) return null;

  const user = await prisma.user.findUnique({
    where: { id: identity.id },
    select: {
      id: true,
      name: true,
      phone: true,
      dealership: true,
      role: true,
      isActivated: true,
      isDeleted: true,
      membershipType: true,
      membershipExpiresAt: true,
    },
  });

  if (!user?.isActivated || user.isDeleted) return null;
  const membershipActive =
    user.role === "ADMIN" ||
    user.membershipType === "PERMANENT" ||
    (user.membershipType === "MONTHLY" &&
      user.membershipExpiresAt !== null &&
      user.membershipExpiresAt > new Date());
  return { ...user, membershipActive };
}
