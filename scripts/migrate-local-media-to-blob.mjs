import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { del, get, put } from "@vercel/blob";
import { Client } from "pg";
import { getImageExtension } from "../src/lib/image-format.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_CONTENT_TYPES = {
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

if (
  !process.env.DATABASE_URL ||
  !process.env.BLOB_READ_WRITE_TOKEN ||
  !process.env.BLOB_READ_WRITE_TOKEN_PUBLIC
) {
  throw new Error(
    "DATABASE_URL and both private and public Blob tokens must be configured.",
  );
}

function isBlobUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname.endsWith(".public.blob.vercel-storage.com") ||
        url.hostname.endsWith(".private.blob.vercel-storage.com"))
    );
  } catch {
    return false;
  }
}

function localSource(value, purpose) {
  if (purpose === "vehicle-media") {
    const match = /^\/uploads\/vehicles\/([^/\\]+)$/i.exec(value);
    if (!match || match[1] === "." || match[1] === "..") return null;
    return path.join(root, "public", "uploads", "vehicles", match[1]);
  }
  if (!/^[0-9a-f-]{36}\.[a-z0-9]+$/i.test(value)) return null;
  return path.join(root, "private_uploads", "reports", value);
}

async function uploadLocalFile(
  value,
  purpose,
  userId,
  uploadedUrls,
  uploadedBySource,
) {
  const cacheKey = `${purpose}:${userId}:${value}`;
  if (uploadedBySource.has(cacheKey)) return uploadedBySource.get(cacheKey);
  const source = localSource(value, purpose);
  if (!source) {
    if (isBlobUrl(value)) return value;
    throw new Error(`Unsupported stored ${purpose} reference encountered.`);
  }

  const bytes = await readFile(source);
  if (bytes.length < 1 || bytes.length > MAX_FILE_SIZE) {
    throw new Error(`A local ${purpose} file is outside the 10 MB limit.`);
  }
  const extension =
    purpose === "report-evidence" &&
    bytes.subarray(0, 5).toString("ascii") === "%PDF-"
      ? "pdf"
      : getImageExtension(bytes);
  if (!extension) {
    throw new Error(`A local ${purpose} file has an unsupported signature.`);
  }
  const contentType =
    extension === "pdf" ? "application/pdf" : IMAGE_CONTENT_TYPES[extension];
  if (!contentType) throw new Error("A local media type is unsupported.");

  const namespace =
    purpose === "vehicle-media"
      ? `vehicle-media/${userId}`
      : `report-evidence/${userId}`;
  const access = purpose === "vehicle-media" ? "public" : "private";
  const token =
    access === "public"
      ? process.env.BLOB_READ_WRITE_TOKEN_PUBLIC
      : process.env.BLOB_READ_WRITE_TOKEN;
  const { url } = await put(
    `${namespace}/${randomUUID()}.${extension}`,
    bytes,
    {
      access,
      token,
      contentType,
      addRandomSuffix: false,
    },
  );
  uploadedUrls.push(url);
  uploadedBySource.set(cacheKey, url);
  return url;
}

async function migrateArray(
  values,
  purpose,
  userId,
  uploadedUrls,
  uploadedBySource,
) {
  const migrated = [];
  for (const value of values) {
    migrated.push(
      await uploadLocalFile(
        value,
        purpose,
        userId,
        uploadedUrls,
        uploadedBySource,
      ),
    );
  }
  return migrated;
}

async function verifyBlob(url) {
  const access = new URL(url).hostname.endsWith(
    ".private.blob.vercel-storage.com",
  )
    ? "private"
    : "public";
  let stream;
  let contentType;
  if (access === "private") {
    const result = await get(url, {
      access: "private",
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    if (!result || result.statusCode !== 200) {
      throw new Error("A private Blob file could not be read.");
    }
    stream = result.stream;
    contentType = result.blob.contentType;
  } else {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`A public Blob file returned HTTP ${response.status}.`);
    }
    stream = response.body;
    contentType = response.headers.get("content-type");
  }
  const reader = stream?.getReader();
  if (!reader) throw new Error("A public Blob file returned no response body.");
  const chunks = [];
  let length = 0;
  try {
    while (length < 64) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      length += value.length;
    }
    if (length === 0) {
      throw new Error("A public Blob file returned an empty response body.");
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
  const extension = new URL(url).pathname.split(".").at(-1)?.toLowerCase();
  const isPdf = extension === "pdf";
  const validSignature = isPdf
    ? new TextDecoder().decode(signature.subarray(0, 5)) === "%PDF-"
    : getImageExtension(signature) === extension;
  const expectedContentType = isPdf
    ? "application/pdf"
    : IMAGE_CONTENT_TYPES[extension];
  if (!validSignature || contentType?.toLowerCase() !== expectedContentType) {
    throw new Error("A public Blob file failed its content verification.");
  }
}

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const uploadedUrls = [];
  const uploadedBySource = new Map();
  const vehicleUpdates = [];
  const reportUpdates = [];
  let committed = false;
  await client.connect();

  try {
    const { rows: vehicles } = await client.query(
      `SELECT id, "ownerId", images, "originalImages", "auctionSheets", "auctionSheetOriginals"
       FROM "Vehicle"`,
    );
    const { rows: reports } = await client.query(
      `SELECT id, "reporterId", "proofFiles" FROM "VehicleReport"`,
    );

    for (const vehicle of vehicles) {
      const ownerId = vehicle.ownerId ?? 0;
      vehicleUpdates.push({
        id: vehicle.id,
        images: await migrateArray(
          vehicle.images,
          "vehicle-media",
          ownerId,
          uploadedUrls,
          uploadedBySource,
        ),
        originalImages: await migrateArray(
          vehicle.originalImages,
          "vehicle-media",
          ownerId,
          uploadedUrls,
          uploadedBySource,
        ),
        auctionSheets: await migrateArray(
          vehicle.auctionSheets,
          "vehicle-media",
          ownerId,
          uploadedUrls,
          uploadedBySource,
        ),
        auctionSheetOriginals: await migrateArray(
          vehicle.auctionSheetOriginals,
          "vehicle-media",
          ownerId,
          uploadedUrls,
          uploadedBySource,
        ),
      });
    }

    for (const report of reports) {
      reportUpdates.push({
        id: report.id,
        proofFiles: await migrateArray(
          report.proofFiles,
          "report-evidence",
          report.reporterId,
          uploadedUrls,
          uploadedBySource,
        ),
      });
    }

    const allUrls = new Set([
      ...vehicleUpdates.flatMap((vehicle) => [
        ...vehicle.images,
        ...vehicle.originalImages,
        ...vehicle.auctionSheets,
        ...vehicle.auctionSheetOriginals,
      ]),
      ...reportUpdates.flatMap((report) => report.proofFiles),
    ]);
    const blobUrls = [...allUrls].filter(isBlobUrl);
    for (const url of blobUrls) await verifyBlob(url);

    await client.query("BEGIN");
    try {
      for (const vehicle of vehicleUpdates) {
        await client.query(
          `UPDATE "Vehicle"
           SET images = $1, "originalImages" = $2, "auctionSheets" = $3,
               "auctionSheetOriginals" = $4
           WHERE id = $5`,
          [
            vehicle.images,
            vehicle.originalImages,
            vehicle.auctionSheets,
            vehicle.auctionSheetOriginals,
            vehicle.id,
          ],
        );
      }
      for (const report of reportUpdates) {
        await client.query(
          `UPDATE "VehicleReport" SET "proofFiles" = $1 WHERE id = $2`,
          [report.proofFiles, report.id],
        );
      }
      await client.query("COMMIT");
      committed = true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }

    const { rows: savedVehicles } = await client.query(
      `SELECT id, images FROM "Vehicle"`,
    );
    const imageUrls = new Set(
      savedVehicles.flatMap((vehicle) => vehicle.images),
    );
    const vehicleImageUrls = [...imageUrls];
    if (
      vehicleImageUrls.some(
        (url) =>
          !new URL(url).hostname.endsWith(".public.blob.vercel-storage.com"),
      )
    ) {
      throw new Error(
        "A vehicle image is not stored in the public Blob store.",
      );
    }
    for (const url of vehicleImageUrls) await verifyBlob(url);

    console.log(
      `Migrated ${vehicleUpdates.length} vehicles and ${reportUpdates.length} reports; reloaded ${vehicleImageUrls.length} unique vehicle image URLs from the database and verified their content.`,
    );
  } catch (error) {
    if (!committed && uploadedUrls.length > 0) {
      try {
        const publicUrls = uploadedUrls.filter((url) =>
          new URL(url).hostname.endsWith(".public.blob.vercel-storage.com"),
        );
        const privateUrls = uploadedUrls.filter((url) =>
          new URL(url).hostname.endsWith(".private.blob.vercel-storage.com"),
        );
        await Promise.all([
          ...(publicUrls.length > 0
            ? [
                del(publicUrls, {
                  token: process.env.BLOB_READ_WRITE_TOKEN_PUBLIC,
                }),
              ]
            : []),
          ...(privateUrls.length > 0
            ? [
                del(privateUrls, {
                  token: process.env.BLOB_READ_WRITE_TOKEN,
                }),
              ]
            : []),
        ]);
      } catch (cleanupError) {
        console.error(
          "Could not remove newly uploaded Blob objects after migration failure.",
          cleanupError,
        );
      }
    }
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error("Local media migration failed.", error);
  process.exitCode = 1;
});
