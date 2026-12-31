type ImageVariant = "thumbnail" | "display" | "large";

export function getMediaUrl(
  filename: string,
  variant: ImageVariant = "display",
) {
  const encodedFilename = encodeURIComponent(filename);
  return `/api/media/${encodedFilename}${filename.toLowerCase().endsWith(".pdf") ? "" : `?variant=${variant}`}`;
}
