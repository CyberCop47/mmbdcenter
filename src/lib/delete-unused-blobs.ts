import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

function getStoreKind(url: string) {
  try {
    const hostname = new URL(url).hostname;
    if (hostname.endsWith(".public.blob.vercel-storage.com")) return "public";
    if (hostname.endsWith(".private.blob.vercel-storage.com")) return "private";
    return null;
  } catch {
    return null;
  }
}

export async function deleteUnusedBlobUrls(urls: string[]) {
  const candidates = [...new Set(urls)];
  if (candidates.length === 0) return;

  const [vehicles, reports, settings] = await Promise.all([
    prisma.vehicle.findMany({
      where: {
        OR: [
          { images: { hasSome: candidates } },
          { originalImages: { hasSome: candidates } },
          { auctionSheets: { hasSome: candidates } },
          { auctionSheetOriginals: { hasSome: candidates } },
        ],
      },
      select: {
        images: true,
        originalImages: true,
        auctionSheets: true,
        auctionSheetOriginals: true,
      },
    }),
    prisma.vehicleReport.findMany({
      where: { proofFiles: { hasSome: candidates } },
      select: { proofFiles: true },
    }),
    prisma.siteSettings.findMany({
      where: { logoUrl: { in: candidates } },
      select: { logoUrl: true },
    }),
  ]);
  const referenced = new Set([
    ...vehicles.flatMap((vehicle) => [
      ...vehicle.images,
      ...vehicle.originalImages,
      ...vehicle.auctionSheets,
      ...vehicle.auctionSheetOriginals,
    ]),
    ...reports.flatMap((report) => report.proofFiles),
    ...settings.flatMap((setting) =>
      setting.logoUrl ? [setting.logoUrl] : [],
    ),
  ]);
  const unused = candidates.filter((url) => !referenced.has(url));
  const publicUrls = unused.filter((url) => getStoreKind(url) === "public");
  const privateUrls = unused.filter((url) => getStoreKind(url) === "private");
  const publicToken = process.env.BLOB_READ_WRITE_TOKEN_PUBLIC;
  const privateToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (publicUrls.length > 0 && !publicToken) {
    throw new Error("Public Blob storage is not configured.");
  }
  if (privateUrls.length > 0 && !privateToken) {
    throw new Error("Private Blob storage is not configured.");
  }
  await Promise.all([
    ...(publicUrls.length > 0 ? [del(publicUrls, { token: publicToken })] : []),
    ...(privateUrls.length > 0
      ? [del(privateUrls, { token: privateToken })]
      : []),
  ]);
}
