"use client";

import { upload } from "@vercel/blob/client";
import { getImageExtension } from "@/lib/image-format";

type BlobUploadPurpose = "vehicle-media" | "report-evidence" | "site-logo";

function contentTypeForExtension(extension: string) {
  const contentTypes: Record<string, string> = {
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
  return contentTypes[extension] ?? null;
}

export async function uploadBlobFile(
  file: File,
  userId: number,
  purpose: BlobUploadPurpose,
) {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const extension =
    purpose === "report-evidence" &&
    new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-"
      ? "pdf"
      : getImageExtension(bytes);
  if (!extension) {
    throw new Error("Choose a supported image or PDF file.");
  }

  const contentType = contentTypeForExtension(extension);
  if (!contentType) throw new Error("This file type is not supported.");
  const fileName = `${crypto.randomUUID()}.${extension}`;
  const pathname = `${purpose}/${userId}/${fileName}`;
  const blob = await upload(pathname, file, {
    access: purpose === "report-evidence" ? "private" : "public",
    contentType,
    handleUploadUrl: "/api/blob/upload",
    clientPayload: purpose,
  });
  return blob.url;
}

export async function deleteUploadedBlobs(urls: string[]) {
  if (urls.length === 0) return;
  const response = await fetch("/api/blob/upload", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ urls }),
  });
  if (!response.ok) {
    throw new Error("Could not clean up uploaded files.");
  }
}
