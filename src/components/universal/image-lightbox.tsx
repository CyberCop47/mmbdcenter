"use client";

import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export type LightboxImage = {
  src: string;
  alt: string;
};

const MIN_ZOOM = 0.5;
const BASE_ZOOM = 1;
const MAX_ZOOM = 5;

export default function ImageLightbox({
  images,
  initialIndex,
  onClose,
}: {
  images: LightboxImage[];
  initialIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(BASE_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ id: number; x: number; y: number } | null>(
    null,
  );
  const image = images[index];

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (images.length < 2) return;
        event.preventDefault();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        setIndex(
          (current) => (current + direction + images.length) % images.length,
        );
        setZoom(BASE_ZOOM);
        setOffset({ x: 0, y: 0 });
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [images.length, onClose]);

  function resetZoom() {
    setZoom(BASE_ZOOM);
    setOffset({ x: 0, y: 0 });
  }

  function changeImage(direction: number) {
    if (images.length < 2) return;
    setIndex(
      (current) => (current + direction + images.length) % images.length,
    );
    resetZoom();
  }

  function zoomAt(nextZoom: number, clientX?: number, clientY?: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const boundedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    if (boundedZoom === MIN_ZOOM) {
      setZoom(MIN_ZOOM);
      setOffset({ x: 0, y: 0 });
      return;
    }

    const bounds = viewport.getBoundingClientRect();
    const pointX =
      (clientX ?? bounds.left + bounds.width / 2) -
      bounds.left -
      bounds.width / 2;
    const pointY =
      (clientY ?? bounds.top + bounds.height / 2) -
      bounds.top -
      bounds.height / 2;
    const imagePointX = (pointX - offset.x) / zoom;
    const imagePointY = (pointY - offset.y) / zoom;
    setOffset({
      x: pointX - imagePointX * boundedZoom,
      y: pointY - imagePointY * boundedZoom,
    });
    setZoom(boundedZoom);
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    zoomAt(
      zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2),
      event.clientX,
      event.clientY,
    );
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch" || zoom !== BASE_ZOOM) return;
    pointerStart.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    if (!start || start.id !== event.pointerId) return;
    pointerStart.current = null;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY)) {
      changeImage(deltaX < 0 ? 1 : -1);
    }
  }

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
      className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-3 text-white backdrop-blur-sm sm:p-5"
    >
      <button
        type="button"
        aria-label="Close image viewer"
        onClick={onClose}
        className="absolute inset-0 size-full cursor-zoom-out"
      />
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
        className="pointer-events-none relative z-10 flex min-h-0 flex-1 touch-pan-y items-center justify-center"
      >
        <div className="relative inline-flex h-full w-fit max-w-full items-center justify-center">
          <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex justify-end">
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-black/60 p-1 shadow-lg">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => zoomAt(zoom / 1.2)}
                className="pointer-events-auto rounded-full p-2 transition hover:bg-white/20 disabled:opacity-40"
              >
                <ZoomOut aria-hidden="true" className="size-4 sm:size-5" />
              </button>
              <span className="min-w-10 text-center text-[11px] tabular-nums text-white/80">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => zoomAt(zoom * 1.2)}
                className="pointer-events-auto rounded-full p-2 transition hover:bg-white/20 disabled:opacity-40"
              >
                <ZoomIn aria-hidden="true" className="size-4 sm:size-5" />
              </button>
              <button
                type="button"
                aria-label="Close image"
                onClick={onClose}
                className="pointer-events-auto rounded-full p-2 transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-4 sm:size-5" />
              </button>
            </div>
          </div>
          <Image
            key={image.src}
            src={image.src}
            alt={image.alt}
            width={1800}
            height={1400}
            unoptimized
            draggable={false}
            className="pointer-events-auto max-h-full max-w-full select-none object-contain"
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
              transformOrigin: "center",
            }}
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => changeImage(-1)}
                className="pointer-events-auto absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white shadow-lg transition hover:bg-black/85"
              >
                <ChevronLeft aria-hidden="true" className="size-6" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => changeImage(1)}
                className="pointer-events-auto absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white shadow-lg transition hover:bg-black/85"
              >
                <ChevronRight aria-hidden="true" className="size-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
