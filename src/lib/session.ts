import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function isOpaqueToken(token: string | undefined): token is string {
  return token !== undefined && OPAQUE_TOKEN_PATTERN.test(token);
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getSessionIdentity(
  sessionToken: string,
  deviceId: string,
) {
  if (!isOpaqueToken(sessionToken) || !isOpaqueToken(deviceId)) return null;

  const session = await prisma.deviceSession.findUnique({
    where: { deviceIdHash: hashToken(deviceId) },
    select: {
      userId: true,
      tokenHash: true,
      expiresAt: true,
      user: { select: { isActivated: true, isDeleted: true, role: true } },
    },
  });

  if (
    !session?.user.isActivated ||
    session.user.isDeleted ||
    session.expiresAt <= new Date()
  ) {
    return null;
  }

  const storedTokenHash = Buffer.from(session.tokenHash, "hex");
  const providedTokenHash = Buffer.from(hashToken(sessionToken), "hex");
  if (
    storedTokenHash.length !== providedTokenHash.length ||
    !timingSafeEqual(storedTokenHash, providedTokenHash)
  ) {
    return null;
  }

  return { id: session.userId, role: session.user.role };
}

export async function getSessionUserId(
  sessionToken: string,
  deviceId: string,
): Promise<number | null> {
  const identity = await getSessionIdentity(sessionToken, deviceId);
  return identity?.id ?? null;
}
