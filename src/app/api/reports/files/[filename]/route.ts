import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

const MIME_TYPES: Record<string, string> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  ico: "image/x-icon",
  jp2: "image/jp2",
  jpg: "image/jpeg",
  jxl: "image/jxl",
  pdf: "application/pdf",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
};

function notFound() {
  return NextResponse.json(
    { error: "Proof file not found" },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (user.role !== "ADMIN" && !user.membershipActive) {
    return NextResponse.json(
      { error: "An active membership is required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { filename } = await context.params;
  const extension = filename.split(".").at(-1)?.toLowerCase();
  if (
    !/^[0-9a-f-]{36}\.[a-z0-9]+$/i.test(filename) ||
    !extension ||
    !Object.hasOwn(MIME_TYPES, extension)
  ) {
    return notFound();
  }

  const report = await prisma.vehicleReport.findFirst({
    where: { proofFiles: { has: filename } },
    select: { id: true, reporterId: true },
  });
  if (!report) return notFound();
  if (user.role !== "ADMIN" && report.reporterId !== user.id) {
    return notFound();
  }

  try {
    const filePath = path.join(
      process.cwd(),
      "private_uploads",
      "reports",
      filename,
    );
    const file = await readFile(filePath);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Content-Security-Policy": "sandbox",
        "Content-Type": MIME_TYPES[extension],
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Could not read report proof file", error);
    return NextResponse.json(
      { error: "Could not read report proof file" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
