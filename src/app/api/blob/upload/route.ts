import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import {
  BLOB_IMAGE_CONTENT_TYPES,
  BLOB_REPORT_CONTENT_TYPES,
  type BlobUploadPurpose,
  getBlobPrefix,
  isOwnedBlobUrl,
} from "@/lib/blob-storage";
import { getCurrentUser } from "@/lib/current-user";
import { deleteUnusedBlobUrls } from "@/lib/delete-unused-blobs";

const IMAGE_EXTENSIONS =
  "(?:avif|bmp|gif|heic|heif|ico|jp2|jpe?g|jxl|png|tiff?)";

function isAllowedPath(
  pathname: string,
  userId: number,
  purpose: BlobUploadPurpose,
) {
  const normalizedPath = pathname.startsWith("/")
    ? pathname.slice(1)
    : pathname;
  const prefix = getBlobPrefix(purpose, userId);
  const extension =
    purpose === "report-evidence"
      ? `${IMAGE_EXTENSIONS}|pdf`
      : IMAGE_EXTENSIONS;
  return new RegExp(
    `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[0-9a-f-]{36}\\.(?:${extension})$`,
    "i",
  ).test(normalizedPath);
}

function getPurposeFromBody(body: HandleUploadBody) {
  if (body.type === "blob.generate-client-token") {
    return body.payload.clientPayload;
  }
  if (body.type === "blob.upload-completed") {
    try {
      const payload = JSON.parse(body.payload.tokenPayload ?? "null");
      return typeof payload?.purpose === "string" ? payload.purpose : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }
  if (!user.membershipActive) {
    return NextResponse.json(
      { error: "An active membership is required to upload files" },
      { status: 403 },
    );
  }
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid upload request" },
      { status: 400 },
    );
  }

  const purpose = getPurposeFromBody(body);
  const token =
    purpose === "vehicle-media"
      ? process.env.BLOB_READ_WRITE_TOKEN_PUBLIC
      : purpose === "report-evidence"
        ? process.env.BLOB_READ_WRITE_TOKEN
        : purpose === "site-logo" && user.role === "ADMIN"
          ? process.env.BLOB_READ_WRITE_TOKEN_PUBLIC
          : null;
  if (!token) {
    return NextResponse.json(
      { error: "Blob storage is not configured for this upload" },
      { status: 503 },
    );
  }

  try {
    const response = await handleUpload({
      request,
      body,
      token,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const uploadPurpose =
          clientPayload === "vehicle-media" ||
          clientPayload === "report-evidence" ||
          (clientPayload === "site-logo" && user.role === "ADMIN")
            ? clientPayload
            : null;
        if (!uploadPurpose || uploadPurpose !== purpose) {
          throw new Error("You are not allowed to upload this file.");
        }
        if (!isAllowedPath(pathname, user.id, uploadPurpose)) {
          console.error("Rejected Blob upload path", {
            pathname,
            purpose: uploadPurpose,
            userId: user.id,
          });
          throw new Error("You are not allowed to upload this file.");
        }

        return {
          allowedContentTypes:
            uploadPurpose === "report-evidence"
              ? BLOB_REPORT_CONTENT_TYPES
              : BLOB_IMAGE_CONTENT_TYPES,
          maximumSizeInBytes: 10 * 1024 * 1024,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify({
            userId: user.id,
            purpose: uploadPurpose,
          }),
        };
      },
    });
    return NextResponse.json(response);
  } catch (error) {
    console.error("Could not authorize Blob upload", error);
    return NextResponse.json(
      { error: "Could not authorize this upload" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid cleanup request" },
      { status: 400 },
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("urls" in body) ||
    !Array.isArray(body.urls) ||
    body.urls.length > 50 ||
    !body.urls.every(
      (url) =>
        isOwnedBlobUrl(url, user.id, "vehicle-media") ||
        isOwnedBlobUrl(url, user.id, "report-evidence") ||
        (user.role === "ADMIN" && isOwnedBlobUrl(url, user.id, "site-logo")),
    )
  ) {
    return NextResponse.json(
      { error: "Invalid uploaded file list" },
      { status: 400 },
    );
  }

  try {
    await deleteUnusedBlobUrls(body.urls);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not clean up uploaded Blob files", error);
    return NextResponse.json(
      { error: "Could not clean up uploaded files" },
      { status: 500 },
    );
  }
}
