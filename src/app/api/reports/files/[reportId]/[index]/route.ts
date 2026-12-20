import { get, head } from "@vercel/blob";
import { NextResponse } from "next/server";
import { isOwnedBlobUrl } from "@/lib/blob-storage";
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
  context: { params: Promise<{ reportId: string; index: string }> },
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

  const { reportId, index } = await context.params;
  const parsedReportId = Number(reportId);
  const parsedIndex = Number(index);
  if (
    !/^[1-9]\d*$/.test(reportId) ||
    !Number.isSafeInteger(parsedReportId) ||
    !/^(?:0|[1-9]\d*)$/.test(index) ||
    !Number.isSafeInteger(parsedIndex)
  ) {
    return notFound();
  }

  const report = await prisma.vehicleReport.findUnique({
    where: { id: parsedReportId },
    select: { reporterId: true, proofFiles: true },
  });
  if (!report || (user.role !== "ADMIN" && report.reporterId !== user.id)) {
    return notFound();
  }
  const url = report.proofFiles[parsedIndex];
  if (!url || !isOwnedBlobUrl(url, report.reporterId, "report-evidence")) {
    return notFound();
  }

  const extension = new URL(url).pathname.split(".").at(-1)?.toLowerCase();
  if (!extension || !Object.hasOwn(MIME_TYPES, extension)) {
    return notFound();
  }

  try {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) throw new Error("Private Blob storage is not configured.");
    const [metadata, result] = await Promise.all([
      head(url, { token }),
      get(url, { access: "private", token }),
    ]);
    if (!result || result.statusCode !== 200 || metadata.size < 1) {
      return notFound();
    }
    if (metadata.contentType !== MIME_TYPES[extension]) return notFound();
    return new NextResponse(result.stream, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${metadata.pathname.split("/").at(-1)}"`,
        "Content-Security-Policy": "sandbox",
        "Content-Length": String(metadata.size),
        "Content-Type": MIME_TYPES[extension],
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Could not read report proof file from Blob", error);
    return NextResponse.json(
      { error: "Could not read report proof file" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
