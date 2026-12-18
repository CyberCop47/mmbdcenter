"use client";

import { Check, Copy, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function getStoredShareLink(uid: string) {
  const key = `vehicle-share-${uid}`;
  try {
    const stored = window.sessionStorage.getItem(key);
    if (!stored) return null;

    const value: unknown = JSON.parse(stored);
    if (
      typeof value !== "object" ||
      value === null ||
      !("url" in value) ||
      typeof value.url !== "string" ||
      !("expiresAt" in value) ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= Date.now()
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    const url = new URL(value.url, window.location.origin);
    if (
      url.origin !== window.location.origin ||
      !/^\/share\/[A-Za-z0-9_-]{43}$/.test(url.pathname)
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    return url.toString();
  } catch (error) {
    console.error("Could not read the temporary vehicle share link", error);
    return null;
  }
}

export default function VehicleShareButton({
  uid,
  className = "",
  compact = false,
  large = false,
  showLabel = false,
}: {
  uid: string;
  className?: string;
  compact?: boolean;
  large?: boolean;
  showLabel?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const pendingRequest = useRef(false);

  useEffect(() => {
    if (!open) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage("Select the link below to copy it.");
    }
  }

  async function handleShareClick() {
    if (shareUrl) {
      setOpen(true);
      setMessage("");
      return;
    }
    if (pendingRequest.current) return;
    const storedUrl = getStoredShareLink(uid);
    if (storedUrl) {
      setShareUrl(storedUrl);
      setOpen(true);
      setMessage("");
      return;
    }

    pendingRequest.current = true;
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/vehicles/${uid}/share`, {
        method: "POST",
      });
      const result: unknown = await response.json();
      const url =
        typeof result === "object" &&
        result !== null &&
        "url" in result &&
        typeof result.url === "string" &&
        /^\/share\/[A-Za-z0-9_-]{43}$/.test(result.url)
          ? result.url
          : null;
      const expiresAt =
        typeof result === "object" &&
        result !== null &&
        "expiresAt" in result &&
        typeof result.expiresAt === "string"
          ? Date.parse(result.expiresAt)
          : Number.NaN;
      if (!response.ok || url === null || !Number.isFinite(expiresAt)) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not create a share link.";
        setMessage(errorMessage);
        setOpen(true);
        return;
      }

      const absoluteUrl = new URL(url, window.location.origin).toString();
      setShareUrl(absoluteUrl);
      try {
        window.sessionStorage.setItem(
          `vehicle-share-${uid}`,
          JSON.stringify({ url: absoluteUrl, expiresAt }),
        );
      } catch (error) {
        console.error("Could not save the temporary vehicle share link", error);
      }
      setOpen(true);
      await copyLink(absoluteUrl);
    } catch {
      setMessage("Could not reach the server.");
      setOpen(true);
    } finally {
      pendingRequest.current = false;
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={loading}
        onClick={() => void handleShareClick()}
        aria-label={`${shareUrl ? "Open share link" : "Create share link"} for vehicle ${uid}`}
        title={shareUrl ? "Open share link" : "Create share link"}
        className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950/90 text-zinc-300 shadow-sm transition hover:border-accent/60 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-60 ${large ? (showLabel ? "h-[38px] rounded-xl px-3" : "size-[38px] rounded-xl") : compact ? "size-7" : "size-8"} ${className}`}
      >
        {loading ? (
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          />
        ) : (
          <Share2 aria-hidden="true" className="size-4" />
        )}
        {showLabel && <span className="text-sm font-medium">Share</span>}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <button
              type="button"
              aria-label="Close share link"
              onClick={() => setOpen(false)}
              className="absolute inset-0 size-full"
            />
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby={`share-link-title-${uid}`}
              className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl"
            >
              <header className="flex items-center justify-between gap-3">
                <h2
                  id={`share-link-title-${uid}`}
                  className="font-semibold text-zinc-100"
                >
                  Share vehicle
                </h2>
                <button
                  type="button"
                  aria-label="Close share link"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </header>
              {shareUrl && (
                <input
                  aria-label="Vehicle share link"
                  readOnly
                  value={shareUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm text-zinc-200 outline-none focus:border-accent"
                />
              )}
              {message && (
                <p
                  aria-live="polite"
                  className={`text-sm ${shareUrl ? "text-zinc-400" : "text-red-300"}`}
                >
                  {message}
                </p>
              )}
              {shareUrl ? (
                <button
                  type="button"
                  onClick={() => void copyLink(shareUrl)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950"
                >
                  {message === "Link copied." ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : (
                    <Copy aria-hidden="true" className="size-4" />
                  )}
                  Copy link
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleShareClick()}
                  className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:opacity-50"
                >
                  {loading ? "Creating…" : "Try again"}
                </button>
              )}
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
