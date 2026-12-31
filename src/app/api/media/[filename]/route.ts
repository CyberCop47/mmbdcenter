import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import {
  getMediaContentType,
  getMediaFilePath,
  type ImageVariant,
  isMediaFilename,
  publicOriginalMediaUrl,
  signedImgproxyUrl,
} from "@/lib/local-media";

function isImageVariant(value: string): value is ImageVariant {
  return value === "thumbnail" || value === "display" || value === "large";
}

function notFound() {
  return new NextResponse(null, { status: 404 });
}

function isMissingFile(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export async function GET(
  request: Request,
  context: RouteContext<"/api/media/[filename]">,
) {
  const { filename } = await context.params;
  if (!isMediaFilename(filename)) return notFound();

  if (filename.toLowerCase().endsWith(".pdf")) {
    if (process.env.NODE_ENV === "production") {
      try {
        return NextResponse.redirect(publicOriginalMediaUrl(filename), {
          status: 307,
          headers: {
            "Cache-Control": "public, max-age=31536000, immutable",
            "Referrer-Policy": "strict-origin-when-cross-origin",
          },
        });
      } catch (error) {
        console.error("Could not build original media URL", error);
        return NextResponse.json(
          { error: "Original media hosting is not configured." },
          { status: 503 },
        );
      }
    }
    try {
      const bytes = await readFile(getMediaFilePath(filename));
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${filename}"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      if (isMissingFile(error)) return notFound();
      console.error("Could not read original report PDF", error);
      return NextResponse.json(
        { error: "Could not read original report PDF." },
        { status: 500 },
      );
    }
  }

  const variantParam =
    new URL(request.url).searchParams.get("variant") ?? "display";
  if (!isImageVariant(variantParam)) {
    return NextResponse.json(
      { error: "Invalid image variant." },
      { status: 400 },
    );
  }

  if (process.env.NODE_ENV !== "production") {
    try {
      const bytes = await readFile(getMediaFilePath(filename));
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": getMediaContentType(filename),
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      if (isMissingFile(error)) return notFound();
      console.error("Could not read local media file", error);
      return NextResponse.json(
        { error: "Could not read local media file." },
        { status: 500 },
      );
    }
  }

  try {
    const imageUrl = signedImgproxyUrl(filename, variantParam);
    return NextResponse.redirect(imageUrl, {
      status: 307,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Referrer-Policy": "strict-origin-when-cross-origin",
      },
    });
  } catch (error) {
    console.error("Could not sign imgproxy image URL", error);
    return NextResponse.json(
      { error: "Image processing is not configured." },
      { status: 503 },
    );
  }
}
