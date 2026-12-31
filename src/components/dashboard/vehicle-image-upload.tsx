"use client";

import { Crop, Star, Trash2, Upload, X } from "lucide-react";
import Image from "next/image";
import type { ClipboardEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import ImageLightbox from "@/components/universal/image-lightbox";
import { getImageExtension } from "@/lib/image-format";

export type VehicleImageSelection = {
  id: string;
  originalFile: File;
  croppedFile: File | null;
};

type VehicleImageUploadKind = "vehicle" | "vehicle-addition" | "auction-sheet";

type CropRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function isImageCandidate(file: File | null): file is File {
  return (
    file !== null &&
    (file.type === "" ||
      file.type === "application/octet-stream" ||
      file.type.startsWith("image/"))
  );
}

async function isImageFile(file: File) {
  if (file.type.split(";")[0].toLowerCase() === "image/svg+xml") return true;
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  return getImageExtension(bytes) !== null;
}

async function rasterizeSvg(file: File) {
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = imageUrl;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare this SVG image.");
    context.drawImage(image, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result
            ? resolve(result)
            : reject(new Error("Could not convert this SVG image.")),
        "image/webp",
        0.95,
      );
    });
    const filename = file.name.replace(/\.svg$/i, "") || "vehicle-image";
    return new File([blob], `${filename}.webp`, { type: "image/webp" });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function ImageCropDialog({
  file,
  onClose,
  onSave,
}: {
  file: File;
  onClose: () => void;
  onSave: (croppedFile: File) => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [crop, setCrop] = useState<CropRectangle | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setImageUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function getPoint(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
  }

  function startCrop(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !dimensions) return;
    const point = getPoint(event);
    dragStart.current = point;
    setCrop({ x: point.x, y: point.y, width: 0, height: 0 });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function updateCrop(event: PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const point = getPoint(event);
    const start = dragStart.current;
    setCrop({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
  }

  async function saveCrop() {
    const image = imageRef.current;
    if (!crop || !image || !dimensions) return;
    if (crop.width < 0.01 || crop.height < 0.01) {
      setError("Drag to select the part of the image to keep.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const sourceX = Math.round(crop.x * dimensions.width);
      const sourceY = Math.round(crop.y * dimensions.height);
      const sourceWidth = Math.max(
        1,
        Math.round(crop.width * dimensions.width),
      );
      const sourceHeight = Math.max(
        1,
        Math.round(crop.height * dimensions.height),
      );
      const canvas = document.createElement("canvas");
      canvas.width = sourceWidth;
      canvas.height = sourceHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the cropped image.");
      context.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        sourceWidth,
        sourceHeight,
      );

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) =>
            result
              ? resolve(result)
              : reject(new Error("Could not create the cropped image.")),
          "image/webp",
          0.92,
        );
      });
      const filename = file.name.replace(/\.[^.]+$/, "") || "vehicle-image";
      onSave(new File([blob], `${filename}-crop.webp`, { type: "image/webp" }));
    } catch (cropError) {
      setError(
        cropError instanceof Error
          ? cropError.message
          : "Could not crop this image.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Close image cropper"
        onClick={onClose}
        disabled={saving}
        className="absolute inset-0 size-full"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-image-title"
        className="relative z-10 max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-4 shadow-2xl sm:p-6"
      >
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="crop-image-title" className="text-lg font-semibold">
              Crop image
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Drag over any area to make a freeform crop. There is no fixed
              aspect ratio.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close image cropper"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div className="flex min-h-48 items-center justify-center overflow-auto rounded-xl bg-black/40 p-3">
          {imageUrl && dimensions ? (
            <div
              className="relative inline-block max-w-full touch-none select-none"
              onPointerDown={startCrop}
              onPointerMove={updateCrop}
              onPointerUp={() => {
                dragStart.current = null;
              }}
              onPointerCancel={() => {
                dragStart.current = null;
              }}
              onLostPointerCapture={() => {
                dragStart.current = null;
              }}
            >
              <Image
                ref={imageRef}
                src={imageUrl}
                alt="Image to crop"
                width={dimensions.width}
                height={dimensions.height}
                unoptimized
                draggable={false}
                className="block max-h-[60vh] max-w-full w-auto object-contain"
              />
              {crop && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0_/_55%)]"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.width * 100}%`,
                    height: `${crop.height * 100}%`,
                  }}
                />
              )}
            </div>
          ) : imageUrl ? (
            <Image
              src={imageUrl}
              alt=""
              width={1}
              height={1}
              unoptimized
              onLoad={(event) => {
                setDimensions({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                });
              }}
              onError={() =>
                setError("Could not load this image for cropping.")
              }
              className="sr-only"
            />
          ) : (
            <p className="text-sm text-zinc-400">Preparing image…</p>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {error}
          </p>
        )}

        <footer className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={saveCrop}
            disabled={!crop || !dimensions || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Crop aria-hidden="true" className="size-4" />
            {saving ? "Cropping…" : "Use crop"}
          </button>
        </footer>
      </section>
    </div>
  );
}

function ImageSelectionPreview({ src }: { src: string | undefined }) {
  return src ? (
    <Image
      src={src}
      alt=""
      width={56}
      height={56}
      unoptimized
      className="size-14 shrink-0 rounded-md object-cover"
    />
  ) : (
    <div className="size-14 shrink-0 animate-pulse rounded-md bg-zinc-800" />
  );
}

export default function VehicleImageUpload({
  kind,
  label,
  description,
  images,
  onChange,
  maxImages = 10,
}: {
  kind: VehicleImageUploadKind;
  label: string;
  description?: string;
  images: VehicleImageSelection[];
  onChange: (images: VehicleImageSelection[]) => void;
  maxImages?: number;
}) {
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const processingRef = useRef(false);
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    const urls = images.map((image) =>
      URL.createObjectURL(image.croppedFile ?? image.originalFile),
    );
    setPreviewUrls(urls);
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [images]);

  function updateImages(nextImages: VehicleImageSelection[]) {
    imagesRef.current = nextImages;
    onChange(nextImages);
  }

  const cropTarget = images.find((image) => image.id === cropTargetId) ?? null;

  async function addFiles(files: File[]) {
    if (processingRef.current) return;
    const availableSlots = Math.max(0, maxImages - imagesRef.current.length);
    const candidates = files.filter(isImageCandidate).slice(0, availableSlots);
    if (candidates.length === 0) return;

    processingRef.current = true;
    setProcessing(true);
    setUploadError(null);
    try {
      const nextFiles: File[] = [];
      for (const file of candidates) {
        if (await isImageFile(file)) nextFiles.push(file);
      }
      if (nextFiles.length === 0) {
        setUploadError("The pasted or selected files aren't supported images.");
        return;
      }

      const preparedFiles = await Promise.all(
        nextFiles.map((file) =>
          file.type.split(";")[0].toLowerCase() === "image/svg+xml"
            ? rasterizeSvg(file)
            : file,
        ),
      );
      updateImages([
        ...imagesRef.current,
        ...preparedFiles.map((originalFile) => ({
          id: crypto.randomUUID(),
          originalFile,
          croppedFile: null,
        })),
      ]);
      if (nextFiles.length < candidates.length) {
        setUploadError("Unsupported files were skipped.");
      }
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Could not read this image.",
      );
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLFieldSetElement>) {
    const clipboard = event.clipboardData;
    const clipboardFiles =
      clipboard.files.length > 0
        ? Array.from(clipboard.files)
        : Array.from(clipboard.items)
            .filter((item) => item.kind === "file")
            .map((item) => item.getAsFile())
            .filter(isImageCandidate);
    const imageFiles = clipboardFiles.filter(isImageCandidate);
    if (imageFiles.length === 0) return;
    event.preventDefault();
    void addFiles(imageFiles);
  }

  return (
    <fieldset
      data-image-upload={kind}
      className="min-w-0 space-y-3 border-0 p-0"
      onPasteCapture={handlePaste}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void addFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <legend className="sr-only">{label} upload area</legend>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-zinc-300">{label}</p>
          <p className="mt-1 text-xs text-zinc-500">
            {description ??
              (kind === "vehicle"
                ? "The first photo is the main listing image. Use Set as main to change it."
                : kind === "auction-sheet"
                  ? "At least one auction sheet page is required."
                  : "New photos will be added to the listing; set the main photo from the existing images.")}
          </p>
        </div>
        <span className="shrink-0 text-xs text-zinc-500">
          {images.length}/{maxImages}
        </span>
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 px-4 py-5 text-center text-sm text-zinc-400 transition hover:border-accent/60">
        <Upload aria-hidden="true" className="size-5 text-accent" />
        <span>Choose images or drop them here</span>
        <span className="text-xs text-zinc-500">
          Image files; up to 10 MB each, 100 MB total
        </span>
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            void addFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </label>
      {processing && (
        <output className="text-xs text-zinc-400">Preparing images…</output>
      )}
      {uploadError && (
        <p role="alert" className="text-xs text-red-300">
          {uploadError}
        </p>
      )}

      {images.length > 0 && (
        <ul className="max-w-full space-y-2 overflow-hidden">
          {images.map((image, index) => (
            <li
              key={image.id}
              className="flex min-w-0 max-w-full flex-wrap items-center gap-2 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950/60 p-2"
            >
              <button
                type="button"
                aria-label={`Preview ${image.originalFile.name || `image ${index + 1}`}`}
                disabled={!previewUrls[index]}
                onClick={() => setPreviewIndex(index)}
                className="size-14 shrink-0 cursor-zoom-in overflow-hidden rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait"
              >
                <ImageSelectionPreview src={previewUrls[index]} />
              </button>
              <span className="min-w-0 flex-1 basis-32 truncate text-sm text-zinc-300">
                {image.originalFile.name || `Pasted image ${index + 1}`}
                {image.croppedFile && (
                  <span className="ml-2 text-xs text-accent">Cropped</span>
                )}
              </span>
              {kind === "vehicle" && (
                <button
                  type="button"
                  aria-pressed={index === 0}
                  aria-label={
                    index === 0
                      ? "Main image"
                      : `Set ${image.originalFile.name || `image ${index + 1}`} as main image`
                  }
                  onClick={() => {
                    const selected = imagesRef.current.find(
                      (entry) => entry.id === image.id,
                    );
                    if (!selected || imagesRef.current[0]?.id === image.id)
                      return;
                    updateImages([
                      selected,
                      ...imagesRef.current.filter(
                        (entry) => entry.id !== image.id,
                      ),
                    ]);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${
                    index === 0
                      ? "border-accent/50 text-accent"
                      : "border-zinc-700 text-zinc-400 hover:border-accent/50"
                  }`}
                >
                  <Star
                    aria-hidden="true"
                    className="size-3.5"
                    fill={index === 0 ? "currentColor" : "none"}
                  />
                  {index === 0 ? "Main image" : "Set as main"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setCropTargetId(image.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1.5 text-xs text-zinc-300 hover:border-accent/50"
              >
                <Crop aria-hidden="true" className="size-3.5" />
                {image.croppedFile ? "Re-crop" : "Crop"}
              </button>
              {image.croppedFile && (
                <button
                  type="button"
                  onClick={() =>
                    updateImages(
                      imagesRef.current.map((entry) =>
                        entry.id === image.id
                          ? { ...entry, croppedFile: null }
                          : entry,
                      ),
                    )
                  }
                  className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800"
                >
                  Original
                </button>
              )}
              <button
                type="button"
                aria-label={`Remove ${image.originalFile.name || `image ${index + 1}`}`}
                onClick={() =>
                  updateImages(
                    imagesRef.current.filter((entry) => entry.id !== image.id),
                  )
                }
                className="shrink-0 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-zinc-500">
        The original is saved automatically if you crop this image.
      </p>

      {cropTarget && (
        <ImageCropDialog
          key={cropTarget.id}
          file={cropTarget.originalFile}
          onClose={() => setCropTargetId(null)}
          onSave={(croppedFile) => {
            updateImages(
              imagesRef.current.map((image) =>
                image.id === cropTarget.id ? { ...image, croppedFile } : image,
              ),
            );
            setCropTargetId(null);
          }}
        />
      )}
      {previewIndex !== null &&
        previewUrls.length === images.length &&
        previewUrls[previewIndex] && (
          <ImageLightbox
            images={previewUrls.map((src, index) => ({
              src,
              alt:
                images[index]?.originalFile.name ||
                `Vehicle image ${index + 1}`,
            }))}
            initialIndex={previewIndex}
            onClose={() => setPreviewIndex(null)}
          />
        )}
    </fieldset>
  );
}
