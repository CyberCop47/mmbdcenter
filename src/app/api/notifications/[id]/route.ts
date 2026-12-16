import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionIdentity } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export async function PATCH(
  _request: Request,
  context: RouteContext<"/api/notifications/[id]">,
) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const identity =
    token && deviceId ? await getSessionIdentity(token, deviceId) : null;
  if (!identity) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  const { id: idValue } = await context.params;
  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json(
      { error: "Invalid notification ID" },
      { status: 400 },
    );
  }

  const updated = await prisma.notification.updateMany({
    where: { id, userId: identity.id, readAt: null },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ success: true, updated: updated.count > 0 });
}
