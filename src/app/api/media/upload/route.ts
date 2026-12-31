import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import {
  deleteUnusedMediaFiles,
  isMediaUploadedBy,
  MAX_MEDIA_FILE_SIZE,
  MediaValidationError,
  storeUploadedMedia,
} from "@/lib/local-media";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);
  if (!user.membershipActive) {
    return errorResponse(
      "An active membership is required to upload files",
      403,
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_MEDIA_FILE_SIZE + 1024 * 1024
  ) {
    return errorResponse("Uploaded files must be 10 MB or smaller", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("Request must contain a file upload", 400);
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return errorResponse("Request must contain a file upload", 400);
  }
  if (file.size > MAX_MEDIA_FILE_SIZE) {
    return errorResponse("Uploaded files must be 10 MB or smaller", 413);
  }
  if (file.size === 0) {
    return errorResponse("Uploaded files cannot be empty", 400);
  }

  try {
    const stored = await storeUploadedMedia(file, user.id);
    return NextResponse.json(stored, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Could not store uploaded media", error);
    return errorResponse(
      error instanceof Error ? error.message : "Could not store uploaded media",
      error instanceof MediaValidationError ? 400 : 500,
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid media cleanup request", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("filenames" in body) ||
    !Array.isArray(body.filenames) ||
    body.filenames.length > 100 ||
    !body.filenames.every(
      (filename) =>
        typeof filename === "string" &&
        (user.role === "ADMIN" || isMediaUploadedBy(filename, user.id)),
    )
  ) {
    return errorResponse("Invalid uploaded file list", 400);
  }

  try {
    await deleteUnusedMediaFiles(body.filenames);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not clean up uploaded media", error);
    return errorResponse("Could not clean up uploaded media", 500);
  }
}
