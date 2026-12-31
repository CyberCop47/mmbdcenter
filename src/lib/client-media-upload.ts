"use client";

export async function uploadMediaFile(file: File) {
  const formData = new FormData();
  formData.set("file", file);
  const response = await fetch("/api/media/upload", {
    method: "POST",
    body: formData,
  });
  const payload: unknown = await response.json();
  if (
    !response.ok ||
    typeof payload !== "object" ||
    payload === null ||
    !("filename" in payload) ||
    typeof payload.filename !== "string"
  ) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "Could not upload file.";
    throw new Error(message);
  }
  return payload.filename;
}

export async function deleteUploadedMedia(filenames: string[]) {
  if (filenames.length === 0) return;
  const response = await fetch("/api/media/upload", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filenames }),
  });
  if (!response.ok) {
    throw new Error("Could not clean up uploaded files.");
  }
}
