import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashToken, isOpaqueToken } from "@/lib/session";
import { DEVICE_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session-config";

export async function POST() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  try {
    if (isOpaqueToken(sessionToken)) {
      await prisma.deviceSession.deleteMany({
        where: { tokenHash: hashToken(sessionToken) },
      });
    }

    cookieStore.delete(SESSION_COOKIE_NAME);
    cookieStore.delete(DEVICE_COOKIE_NAME);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Logout failed", error);
    return NextResponse.json(
      { error: "Could not end the session. Please try again." },
      { status: 500 },
    );
  }
}
