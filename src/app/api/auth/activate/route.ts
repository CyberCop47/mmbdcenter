import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { normalizePhoneNumber } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { hashToken, isOpaqueToken } from "@/lib/session";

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
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const activationCode =
    typeof body.activationCode === "string" ? body.activationCode : "";

  if (!phone || !name || !password || !isOpaqueToken(activationCode)) {
    return NextResponse.json(
      { error: "Phone, activation code, name, and password are required" },
      { status: 400 },
    );
  }
  if (phone.length > 32) {
    return NextResponse.json(
      { error: "Phone number must be 32 characters or fewer" },
      { status: 400 },
    );
  }
  if (name.length > 100) {
    return NextResponse.json(
      { error: "Name must be 100 characters or fewer" },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 },
    );
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json(
      { error: "Password must be 72 UTF-8 bytes or fewer" },
      { status: 400 },
    );
  }

  try {
    const user = await prisma.user.findUnique({ where: { phone } });
    const now = new Date();
    const submittedCodeHash = hashToken(activationCode);
    const storedCodeHash = user?.activationCodeHash
      ? Buffer.from(user.activationCodeHash, "hex")
      : Buffer.alloc(0);
    const providedCodeHash = Buffer.from(submittedCodeHash, "hex");
    const codeMatches =
      storedCodeHash.length === providedCodeHash.length &&
      storedCodeHash.length > 0 &&
      timingSafeEqual(storedCodeHash, providedCodeHash);

    if (
      !user ||
      !user.dealership.trim() ||
      user.isActivated ||
      user.isDeleted ||
      user.passwordHash ||
      !user.activationExpiresAt ||
      user.activationExpiresAt <= now ||
      !codeMatches
    ) {
      return NextResponse.json(
        { error: "Phone number or activation code is invalid or expired" },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await prisma.user.updateMany({
      where: {
        phone,
        isActivated: false,
        isDeleted: false,
        passwordHash: null,
        activationCodeHash: submittedCodeHash,
        activationExpiresAt: { gt: new Date() },
      },
      data: {
        name,
        passwordHash,
        isActivated: true,
        activationCodeHash: null,
        activationCodeEncrypted: null,
        activationExpiresAt: null,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { error: "Phone number or activation code is invalid or expired" },
        { status: 400 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Account activation failed", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
