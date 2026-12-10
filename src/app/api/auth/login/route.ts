import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { createOpaqueToken, hashToken, isOpaqueToken } from "@/lib/session";
import {
  DEVICE_COOKIE_NAME,
  getDeviceCookieOptions,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/session-config";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 },
    );
  }

  if (!isRecord(body)) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const phone =
    typeof body.phone === "string" ? normalizePhoneNumber(body.phone) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!phone || !password) {
    return NextResponse.json(
      { error: "Phone and password are required" },
      { status: 400 },
    );
  }
  if (phone.length > 32 || Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { phone } });

  if (!user?.isActivated || user.isDeleted || !user.passwordHash) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const existingDeviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const deviceId = isOpaqueToken(existingDeviceId)
    ? existingDeviceId
    : createOpaqueToken();
  const sessionToken = createOpaqueToken();
  const deviceIdHash = hashToken(deviceId);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

  await prisma.deviceSession.upsert({
    where: { deviceIdHash },
    create: {
      deviceIdHash,
      tokenHash: hashToken(sessionToken),
      expiresAt,
      userId: user.id,
    },
    update: {
      tokenHash: hashToken(sessionToken),
      expiresAt,
      userId: user.id,
    },
  });

  cookieStore.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
  cookieStore.set(DEVICE_COOKIE_NAME, deviceId, getDeviceCookieOptions());

  return NextResponse.json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
    },
  });
}
