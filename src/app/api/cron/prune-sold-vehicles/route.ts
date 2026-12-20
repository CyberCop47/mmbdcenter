import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { permanentlyDeleteVehicle } from "@/lib/permanently-delete-vehicle";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Scheduled cleanup is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const soldBefore = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const candidates = await prisma.vehicle.findMany({
    where: {
      isSold: true,
      isRemoved: false,
      soldAt: { lte: soldBefore },
      reports: { none: { status: "PENDING" } },
    },
    select: { uid: true },
  });

  let deleted = 0;
  let cleanupWarnings = 0;
  for (const { uid } of candidates) {
    const result = await permanentlyDeleteVehicle(uid, {
      kind: "sold-expiry",
      soldBefore,
    });
    if (!result.deleted) continue;
    deleted += 1;
    if (result.cleanupWarning) cleanupWarnings += 1;
  }

  return NextResponse.json(
    {
      deleted,
      skipped: candidates.length - deleted,
      cleanupWarnings,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
