import { get, head } from "@vercel/blob";
import { getImageExtension } from "@/lib/image-format";

export type BlobUploadPurpose =
  | "vehicle-media"
  | "report-evidence"
  | "site-logo";

const IMAGE_CONTENT_TYPES = [
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/jp2",
  "image/jpeg",
  "image/jxl",
  "image/png",
  "image/tiff",
  "image/webp",
  "image/x-icon",
];

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  ico: "image/x-icon",
  jp2: "image/jp2",
  jpg: "image/jpeg",
  jxl: "image/jxl",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
};

export function getBlobPrefix(purpose: BlobUploadPurpose, userId: number) {
  return `${purpose}/${userId}/`;
}

export function isOwnedBlobUrl(
  value: unknown,
  userId: number,
  purpose: BlobUploadPurpose,
) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    const expectedStoreSuffix =
      purpose === "report-evidence"
        ? ".private.blob.vercel-storage.com"
        : ".public.blob.vercel-storage.com";
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(expectedStoreSuffix) &&
      decodeURIComponent(url.pathname).startsWith(
        `/${getBlobPrefix(purpose, userId)}`,
      )
    );
  } catch {
    return false;
  }
}

export async function inspectBlob(
  url: string,
  purpose: BlobUploadPurpose,
  userId: number,
) {
  if (!isOwnedBlobUrl(url, userId, purpose)) {
    throw new Error("Uploaded file is not owned by this account.");
  }

  const access = purpose === "report-evidence" ? "private" : "public";
  const token =
    purpose === "report-evidence"
      ? process.env.BLOB_READ_WRITE_TOKEN
      : process.env.BLOB_READ_WRITE_TOKEN_PUBLIC;
  if (!token) throw new Error("Blob storage is not configured.");

  const metadata = await head(url, { token });
  if (metadata.size < 1 || metadata.size > 10 * 1024 * 1024) {
    throw new Error("Uploaded files must be 10 MB or smaller.");
  }

  const prefix = getBlobPrefix(purpose, userId);
  if (!metadata.pathname.startsWith(prefix)) {
    throw new Error("Uploaded file path is invalid.");
  }

  const result = await get(url, { access, token });
  if (!result || result.statusCode !== 200) {
    throw new Error("Uploaded file could not be verified.");
  }

  const reader = result.stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (length < 64) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      length += value.length;
    }
  } finally {
    await reader.cancel();
  }

  const signature = new Uint8Array(Math.min(length, 64));
  let offset = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, signature.length - offset);
    signature.set(part, offset);
    offset += part.length;
    if (offset >= signature.length) break;
  }

  const extension = metadata.pathname.split(".").at(-1)?.toLowerCase();
  if (purpose === "report-evidence" && extension === "pdf") {
    if (
      new TextDecoder().decode(signature.subarray(0, 5)) !== "%PDF-" ||
      metadata.contentType?.toLowerCase() !== "application/pdf"
    ) {
      throw new Error("Uploaded proof files must be valid images or PDFs.");
    }
    return metadata;
  }

  const imageExtension = getImageExtension(signature);
  if (!imageExtension || imageExtension !== extension) {
    throw new Error(
      "Uploaded images must have a valid supported image format.",
    );
  }
  if (
    !extension ||
    metadata.contentType?.toLowerCase() !== MIME_TYPES_BY_EXTENSION[extension]
  ) {
    throw new Error("Uploaded file content type is not supported.");
  }

  return metadata;
}

export const BLOB_IMAGE_CONTENT_TYPES = IMAGE_CONTENT_TYPES;

export const BLOB_REPORT_CONTENT_TYPES = [
  ...IMAGE_CONTENT_TYPES,
  "application/pdf",
];
