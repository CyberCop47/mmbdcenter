import { createHmac, randomUUID } from "node:crypto";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getImageExtension } from "@/lib/image-format";
import { prisma } from "@/lib/prisma";

export const MAX_MEDIA_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_VEHICLE_MEDIA_SIZE = 100 * 1024 * 1024;

export class MediaValidationError extends Error {}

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

const MEDIA_FILENAME =
  /^[1-9]\d*-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:avif|bmp|gif|heic|heif|ico|jp2|jpe?g|jxl|pdf|png|tiff?)$/i;

export type ImageVariant = "thumbnail" | "display" | "large";

const IMGPROXY_OPTIONS: Record<ImageVariant, string> = {
  thumbnail: "rs:fill:320:240/g:sm",
  display: "rs:fit:1600:1600",
  large: "rs:fit:2000:2000",
};

export function isMediaFilename(value: unknown): value is string {
  return typeof value === "string" && MEDIA_FILENAME.test(value);
}

export function isMediaUploadedBy(value: unknown, userId: number) {
  if (!isMediaFilename(value)) return false;
  return Number(value.slice(0, value.indexOf("-"))) === userId;
}

export function getMediaDirectory() {
  const configuredDirectory = process.env.CAR_IMAGE_STORAGE_DIR?.trim();
  return path.resolve(
    /*turbopackIgnore: true*/
    configuredDirectory ||
      path.join(process.cwd(), "data", "car-images", "originals"),
  );
}

export function getMediaFilePath(filename: string) {
  if (!isMediaFilename(filename)) {
    throw new MediaValidationError("Invalid media filename.");
  }
  const directory = getMediaDirectory();
  const filePath = path.resolve(directory, filename);
  if (!filePath.startsWith(`${directory}${path.sep}`)) {
    throw new MediaValidationError(
      "Media path is outside the configured storage directory.",
    );
  }
  return filePath;
}

export function getMediaContentType(filename: string) {
  if (!isMediaFilename(filename)) {
    throw new MediaValidationError("Invalid media filename.");
  }
  const extension = filename.split(".").at(-1)?.toLowerCase();
  if (!extension || !MIME_TYPES[extension]) {
    throw new MediaValidationError("Unsupported media file type.");
  }
  return MIME_TYPES[extension];
}

export async function inspectMediaFile(filename: string) {
  let metadata: Awaited<ReturnType<typeof stat>>;
  try {
    metadata = await stat(/*turbopackIgnore: true*/ getMediaFilePath(filename));
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      throw new MediaValidationError("An uploaded file no longer exists.");
    }
    throw error;
  }
  if (!metadata.isFile()) {
    throw new MediaValidationError("Media file is not a regular file.");
  }
  return {
    filename,
    size: metadata.size,
    contentType: getMediaContentType(filename),
  };
}

export async function inspectMediaFiles(filenames: string[]) {
  const uniqueFilenames = [...new Set(filenames)];
  const files = await Promise.all(
    uniqueFilenames.map((filename) => inspectMediaFile(filename)),
  );
  if (files.some((file) => file.size < 1 || file.size > MAX_MEDIA_FILE_SIZE)) {
    throw new MediaValidationError("Uploaded files must be 10 MB or smaller.");
  }
  return files;
}

export async function storeUploadedMedia(file: File, userId: number) {
  if (file.size < 1 || file.size > MAX_MEDIA_FILE_SIZE) {
    throw new MediaValidationError("Uploaded files must be 10 MB or smaller.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf =
    bytes.length >= 5 &&
    new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";
  const extension = pdf ? "pdf" : getImageExtension(bytes);
  if (!extension) {
    throw new MediaValidationError("Choose a supported image or PDF file.");
  }

  const filename = `${userId}-${randomUUID()}.${extension}`;
  const directory = getMediaDirectory();
  await mkdir(directory, { recursive: true });
  await writeFile(getMediaFilePath(filename), bytes, { flag: "wx" });
  return {
    filename,
    size: file.size,
    contentType: MIME_TYPES[extension],
  };
}

export async function deleteUnusedMediaFiles(filenames: string[]) {
  const uniqueFilenames = [...new Set(filenames)];
  for (const filename of uniqueFilenames) {
    if (!isMediaFilename(filename)) {
      throw new MediaValidationError("Invalid media filename.");
    }

    const [vehicleReferences, reportReferences] = await Promise.all([
      prisma.vehicle.count({
        where: {
          OR: [
            { images: { has: filename } },
            { originalImages: { has: filename } },
            { auctionSheets: { has: filename } },
            { auctionSheetOriginals: { has: filename } },
          ],
        },
      }),
      prisma.vehicleReport.count({
        where: { proofFiles: { has: filename } },
      }),
    ]);
    if (vehicleReferences > 0 || reportReferences > 0) continue;

    try {
      await unlink(getMediaFilePath(filename));
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        continue;
      }
      throw error;
    }
  }
}

function getOriginalsBaseUrl() {
  const configuredUrl = process.env.ORIGINALS_BASE_URL;
  if (!configuredUrl) {
    throw new Error("Original media hosting is not configured.");
  }
  const url = new URL(configuredUrl);
  const pathname = url.pathname.replace(/\/+$/, "");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !pathname.endsWith("/originals")
  ) {
    throw new Error(
      "Original media hosting must use HTTPS and end in /originals.",
    );
  }
  return `${url.origin}${pathname}`;
}

export function publicOriginalMediaUrl(filename: string) {
  if (!isMediaFilename(filename)) {
    throw new MediaValidationError("Invalid media filename.");
  }
  return `${getOriginalsBaseUrl()}/${filename}`;
}

export function signedImgproxyUrl(
  filename: string,
  variant: ImageVariant = "display",
) {
  if (!isMediaFilename(filename) || filename.toLowerCase().endsWith(".pdf")) {
    throw new MediaValidationError(
      "Only supported image files can be processed by imgproxy.",
    );
  }
  const keyHex = process.env.IMGPROXY_KEY;
  const saltHex = process.env.IMGPROXY_SALT;
  const imgproxyBaseUrl = process.env.IMGPROXY_BASE_URL;
  if (
    !keyHex ||
    !/^[0-9a-f]{64}$/i.test(keyHex) ||
    !saltHex ||
    !/^[0-9a-f]{64}$/i.test(saltHex) ||
    !imgproxyBaseUrl
  ) {
    throw new Error("imgproxy image hosting is not configured.");
  }

  const imgproxyBase = new URL(imgproxyBaseUrl);
  const originalsBaseUrl = getOriginalsBaseUrl();
  const originalsBase = new URL(originalsBaseUrl);
  const imgproxyPath = imgproxyBase.pathname.replace(/\/+$/, "");
  if (
    imgproxyBase.protocol !== "https:" ||
    originalsBase.protocol !== "https:" ||
    imgproxyBase.origin !== originalsBase.origin ||
    imgproxyBase.username ||
    imgproxyBase.password ||
    imgproxyBase.search ||
    imgproxyBase.hash ||
    !imgproxyPath.endsWith("/img")
  ) {
    throw new Error(
      "imgproxy and originals must use the same HTTPS origin with /img and /originals paths.",
    );
  }

  const sourceUrl = `${originalsBaseUrl}/${filename}`;
  const path = `/${IMGPROXY_OPTIONS[variant]}/plain/${sourceUrl}`;
  const signature = createHmac("sha256", Buffer.from(keyHex, "hex"))
    .update(Buffer.from(saltHex, "hex"))
    .update(path)
    .digest("base64url");
  return `${imgproxyBase.origin}${imgproxyPath}/${signature}${path}`;
}
