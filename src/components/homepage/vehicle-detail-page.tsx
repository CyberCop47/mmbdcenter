"use client";

import { Check, Copy, Flag, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import VehicleShareButton from "@/components/homepage/vehicle-share-button";
import ImageLightbox from "@/components/universal/image-lightbox";
import { usePriceVisibility } from "@/components/universal/price-visibility-provider";
import {
  deleteUploadedMedia,
  uploadMediaFile,
} from "@/lib/client-media-upload";
import { getMediaUrl } from "@/lib/media-url";
import type { VehicleListing } from "@/lib/vehicle";

const currency = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("en-BD");

export default function VehicleDetailPage({
  vehicle,
  serialNumber,
  currentUserId,
  isAdmin,
  hasPendingReport,
  pendingSales,
}: {
  vehicle: VehicleListing;
  serialNumber: number | null;
  currentUserId: number;
  isAdmin: boolean;
  hasPendingReport: boolean;
  pendingSales: {
    id: number;
    requester: { id: number; name: string | null; phone: string };
    createdAt: string;
  }[];
}) {
  const router = useRouter();
  const { pricesVisible } = usePriceVisibility();
  const [activePhoto, setActivePhoto] = useState(0);
  const [activeSheet, setActiveSheet] = useState(0);
  const [preview, setPreview] = useState<{
    images: { src: string; alt: string }[];
    initialIndex: number;
  } | null>(null);
  const vehiclePhotoStripRef = useRef<HTMLDivElement>(null);
  const photoDragRef = useRef<{
    startX: number;
    startScrollLeft: number;
    didDrag: boolean;
    pointerId: number;
  } | null>(null);
  const suppressPhotoClickRef = useRef(false);
  const [contactDialog, setContactDialog] = useState<
    "contact" | "request" | null
  >(null);
  const [reportTitle, setReportTitle] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportFiles, setReportFiles] = useState<File[]>([]);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [phoneCopyStatus, setPhoneCopyStatus] = useState("");
  const [working, setWorking] = useState(false);
  const isOwner = vehicle.ownerId === currentUserId;
  const canManage = isOwner || isAdmin;
  const contactPhone =
    vehicle.isPublic === false && vehicle.contactOwner === "OTHER"
      ? vehicle.privateOwnerPhone
      : vehicle.owner?.phone;
  const canContactOwner =
    !!vehicle.owner &&
    !!contactPhone &&
    (!isOwner ||
      (vehicle.isPublic === false && vehicle.contactOwner === "OTHER"));
  const hasPendingSales = pendingSales.length > 0;
  const hasMyPendingSale = pendingSales.some(
    (sale) => sale.requester.id === currentUserId,
  );

  async function copyOwnerPhone() {
    try {
      await navigator.clipboard.writeText(contactPhone ?? "");
      setPhoneCopyStatus("Phone number copied.");
    } catch {
      setPhoneCopyStatus(
        "Could not copy the phone number. Please copy it manually.",
      );
    }
  }

  async function sendAction(url: string, method: string, body?: unknown) {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const detail =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not complete the request.";
        setError(detail);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Could not reach the server. Please try again.");
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function reportVehicle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setWorking(true);
    setError("");
    setMessage("");
    const uploadedUrls: string[] = [];
    try {
      for (const file of reportFiles) {
        uploadedUrls.push(await uploadMediaFile(file));
      }
      const response = await fetch(`/api/vehicles/${vehicle.uid}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reportTitle,
          description: reportDescription,
          proofFiles: uploadedUrls,
        }),
      });
      let result: unknown;
      try {
        result = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }
      if (
        !response.ok ||
        typeof result !== "object" ||
        result === null ||
        !("success" in result) ||
        result.success !== true
      ) {
        const detail =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not submit the report.";
        throw new Error(detail);
      }

      setReportTitle("");
      setReportDescription("");
      setReportFiles([]);
      if (proofInputRef.current) proofInputRef.current.value = "";
      setReportOpen(false);
      setMessage(
        "Report submitted. The listing is hidden while it is reviewed.",
      );
      router.refresh();
    } catch (submitError) {
      if (uploadedUrls.length > 0) {
        try {
          await deleteUploadedMedia(uploadedUrls);
        } catch (cleanupError) {
          console.error(
            "Could not clean up report evidence uploads",
            cleanupError,
          );
        }
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not submit the report.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function requestSale() {
    if (!isOwner) {
      setError("");
      setContactDialog("request");
      return;
    }

    const success = await sendAction(
      `/api/vehicles/${vehicle.uid}/sales`,
      "POST",
    );
    if (success) {
      setMessage(
        isOwner
          ? "Vehicle marked as sold and moved to the archive."
          : "Sale request sent to the owner for confirmation.",
      );
    }
  }

  async function confirmSaleRequest() {
    const success = await sendAction(
      `/api/vehicles/${vehicle.uid}/sales`,
      "POST",
    );
    if (success) {
      setContactDialog(null);
      setMessage("Sale request sent to the owner for confirmation.");
    }
  }

  async function answerSale(id: number, decision: "CONFIRMED" | "DECLINED") {
    const success = await sendAction(`/api/vehicle-sales/${id}`, "PATCH", {
      decision,
    });
    if (success) setMessage("Sale request updated.");
  }

  const detailItems = [
    ["Brand", vehicle.brand],
    ["Model", vehicle.model],
    ["Color", vehicle.color],
    ["Year", String(vehicle.year)],
    ["Engine capacity", `${number.format(vehicle.engineCc)} cc`],
    ["Mileage", `${number.format(vehicle.mileage)} km`],
    ["Mode", vehicle.mode?.name ?? "UNSPECIFIED"],
    ["Auction grade", vehicle.auctionGrade],
    ["Chassis number", vehicle.chassisNumber],
  ];

  return (
    <main className="min-h-dvh bg-zinc-950 text-zinc-50">
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6 lg:px-8">
        <Link href="/" className="text-sm text-accent hover:underline">
          ← Back to inventory
        </Link>
        <header className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-accent">
              {serialNumber
                ? `Vehicle SN ${serialNumber}`
                : vehicle.isSold
                  ? "Vehicle SOLD"
                  : "Archived vehicle"}
            </p>
            <h1 className="mt-1 text-3xl font-semibold">
              {vehicle.brand} {vehicle.model}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!vehicle.isSold &&
              !vehicle.isRemoved &&
              vehicle.isPublic !== false && (
                <VehicleShareButton uid={vehicle.uid} large showLabel />
              )}
            {!isOwner && !vehicle.isSold && !vehicle.isRemoved && (
              <button
                type="button"
                onClick={() => setReportOpen((open) => !open)}
                className="inline-flex items-center gap-2 rounded-xl border border-red-800/80 bg-red-950/70 px-4 py-2 text-sm font-medium text-red-200 shadow-sm shadow-red-950/40 transition hover:border-red-600 hover:bg-red-900/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                <Flag aria-hidden="true" className="size-4" />
                {reportOpen ? "Cancel report" : "Report vehicle"}
              </button>
            )}
            {canManage && (
              <Link
                href="/dashboard/cars"
                className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:border-accent/50 hover:text-accent"
              >
                Manage cars
              </Link>
            )}
          </div>
        </header>

        {(error || message) && (
          <p
            role={error ? "alert" : "status"}
            className={`mb-5 rounded-xl border p-3 text-sm ${
              error
                ? "border-red-900/60 bg-red-950/30 text-red-200"
                : "border-emerald-900/60 bg-emerald-950/30 text-emerald-200"
            }`}
          >
            {error || message}
          </p>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(20rem,1.3fr)_minmax(20rem,1fr)]">
          <section className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <h2 className="mb-3 font-semibold">Auction sheet</h2>
            {vehicle.auctionSheets.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPreview({
                      images: vehicle.auctionSheets.map((src, index) => ({
                        src: getMediaUrl(src, "large"),
                        alt: `Auction sheet ${index + 1}`,
                      })),
                      initialIndex: activeSheet,
                    })
                  }
                  className="block w-full cursor-zoom-in overflow-hidden rounded-xl bg-black"
                >
                  <Image
                    src={getMediaUrl(
                      vehicle.auctionSheets[activeSheet],
                      "large",
                    )}
                    alt={`Auction sheet ${activeSheet + 1}`}
                    width={900}
                    height={1200}
                    unoptimized
                    className="max-h-[70vh] w-full object-contain"
                  />
                </button>
                {vehicle.auctionSheets.length > 1 && (
                  <div className="mt-3 flex min-w-0 max-w-full touch-pan-x gap-2 overflow-x-auto overflow-y-hidden pb-1">
                    {vehicle.auctionSheets.map((sheet, index) => (
                      <button
                        key={sheet}
                        type="button"
                        aria-label={`Show auction sheet ${index + 1}`}
                        aria-pressed={activeSheet === index}
                        onClick={() => setActiveSheet(index)}
                        className={`size-14 shrink-0 overflow-hidden rounded-lg border ${
                          activeSheet === index
                            ? "border-accent"
                            : "border-zinc-700"
                        }`}
                      >
                        <Image
                          src={getMediaUrl(sheet, "thumbnail")}
                          alt=""
                          width={56}
                          height={56}
                          unoptimized
                          className="size-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-zinc-500">
                No auction sheet provided.
              </p>
            )}
          </section>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <h2 className="mb-3 font-semibold">Vehicle photos</h2>
            <button
              type="button"
              onClick={() =>
                setPreview({
                  images: vehicle.images.map((src, index) => ({
                    src: getMediaUrl(src, "large"),
                    alt: `${vehicle.brand} ${vehicle.model}, photo ${index + 1}`,
                  })),
                  initialIndex: activePhoto,
                })
              }
              className="block aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-xl bg-black"
            >
              {vehicle.images[activePhoto] && (
                <Image
                  src={getMediaUrl(vehicle.images[activePhoto], "large")}
                  alt={`${vehicle.brand} ${vehicle.model}, photo ${activePhoto + 1}`}
                  width={1200}
                  height={800}
                  unoptimized
                  className="size-full object-contain"
                />
              )}
            </button>
            {vehicle.images.length > 1 && (
              <div className="mt-3 min-w-0 max-w-full overflow-hidden">
                <div
                  ref={vehiclePhotoStripRef}
                  className="flex w-full max-w-full touch-pan-x cursor-grab select-none gap-2 overflow-x-auto overflow-y-hidden pb-1 active:cursor-grabbing"
                  onPointerDown={(event) => {
                    suppressPhotoClickRef.current = false;
                    if (event.pointerType === "touch" || event.button !== 0)
                      return;
                    const strip = event.currentTarget;
                    photoDragRef.current = {
                      startX: event.clientX,
                      startScrollLeft: strip.scrollLeft,
                      didDrag: false,
                      pointerId: event.pointerId,
                    };
                  }}
                  onPointerMove={(event) => {
                    const drag = photoDragRef.current;
                    if (!drag || event.pointerId !== drag.pointerId) return;
                    const delta = event.clientX - drag.startX;
                    if (Math.abs(delta) > 4 && !drag.didDrag) {
                      drag.didDrag = true;
                      event.currentTarget.setPointerCapture(drag.pointerId);
                    }
                    if (drag.didDrag && vehiclePhotoStripRef.current) {
                      vehiclePhotoStripRef.current.scrollLeft =
                        drag.startScrollLeft - delta;
                    }
                  }}
                  onPointerUp={() => {
                    if (photoDragRef.current?.didDrag) {
                      suppressPhotoClickRef.current = true;
                      window.setTimeout(() => {
                        suppressPhotoClickRef.current = false;
                      }, 0);
                    }
                    photoDragRef.current = null;
                  }}
                  onPointerCancel={() => {
                    photoDragRef.current = null;
                  }}
                  onClickCapture={(event) => {
                    if (!suppressPhotoClickRef.current) return;
                    event.preventDefault();
                    event.stopPropagation();
                    suppressPhotoClickRef.current = false;
                  }}
                >
                  {vehicle.images.map((image, index) => (
                    <button
                      key={image}
                      type="button"
                      aria-label={`Show vehicle photo ${index + 1}`}
                      aria-pressed={activePhoto === index}
                      onClick={() => setActivePhoto(index)}
                      className={`size-16 shrink-0 overflow-hidden rounded-lg border ${
                        activePhoto === index
                          ? "border-accent"
                          : "border-zinc-700"
                      }`}
                    >
                      <Image
                        src={getMediaUrl(image, "thumbnail")}
                        alt=""
                        width={64}
                        height={64}
                        unoptimized
                        className="size-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold">Vehicle details</h2>
              <p className="text-lg font-semibold text-accent">
                {pricesVisible ? currency.format(vehicle.price) : "••••••"}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              {detailItems.map(([label, value]) => (
                <div
                  key={label}
                  className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3"
                >
                  <dt className="text-xs text-zinc-500">{label}</dt>
                  <dd
                    className={`mt-1 break-words text-sm ${
                      label === "Mode" && !vehicle.mode
                        ? "font-semibold text-red-400"
                        : "text-zinc-200"
                    }`}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {vehicle.description && (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-3">
                <p className="text-xs text-zinc-500">Description</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-200">
                  {vehicle.description}
                </p>
              </div>
            )}
            {vehicle.isPublic !== false &&
              hasPendingReport &&
              !vehicle.isSold &&
              !vehicle.isRemoved && (
                <p className="rounded-xl border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
                  Sale actions are paused while this vehicle report is reviewed.
                </p>
              )}
            {vehicle.isPublic !== false &&
              !hasPendingReport &&
              !vehicle.isSold &&
              !vehicle.isRemoved &&
              (isOwner && hasPendingSales ? (
                <p className="rounded-xl border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
                  Resolve the pending sale request
                  {pendingSales.length === 1 ? "" : "s"} below before marking
                  this vehicle sold.
                </p>
              ) : !isOwner && hasMyPendingSale ? (
                <p className="rounded-xl border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
                  Your sale request is awaiting the owner’s decision.
                </p>
              ) : (
                <button
                  type="button"
                  disabled={working || !vehicle.ownerId}
                  onClick={() => void requestSale()}
                  className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-accent/90 disabled:opacity-50"
                >
                  {working
                    ? "Please wait…"
                    : isOwner
                      ? "Mark as sold"
                      : "Request sale confirmation"}
                </button>
              ))}
            {canContactOwner && !vehicle.isSold && !vehicle.isRemoved && (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setContactDialog("contact");
                }}
                className="w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-accent/60 hover:text-accent"
              >
                Contact vehicle owner
              </button>
            )}
            {isOwner &&
              vehicle.isPublic !== false &&
              pendingSales.length > 0 && (
                <section className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="font-medium">Sale requests</h3>
                  {pendingSales.map((sale) => (
                    <div
                      key={sale.id}
                      className="rounded-lg border border-zinc-800 p-3"
                    >
                      <p className="text-sm text-zinc-200">
                        A staff member requests to mark this vehicle sold.
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={working || hasPendingReport}
                          onClick={() => void answerSale(sale.id, "CONFIRMED")}
                          className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-zinc-950"
                        >
                          Confirm sold
                        </button>
                        <button
                          type="button"
                          disabled={working}
                          onClick={() => void answerSale(sale.id, "DECLINED")}
                          className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}
          </section>
        </div>
      </div>

      {!isOwner && !vehicle.isSold && !vehicle.isRemoved && reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close report form"
            onClick={() => setReportOpen(false)}
            className="absolute inset-0 size-full cursor-default"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-vehicle-title"
            className="relative z-10 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-red-900/70 bg-zinc-950 p-5 shadow-2xl shadow-red-950/30 sm:p-6"
          >
            <header className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-red-400">
                  Vehicle report
                </p>
                <h2
                  id="report-vehicle-title"
                  className="mt-1 text-xl font-semibold text-zinc-100"
                >
                  Report this vehicle
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Explain the issue and include proof if available.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close report form"
                onClick={() => setReportOpen(false)}
                className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>
            <form onSubmit={reportVehicle} className="space-y-4">
              <label className="block text-sm font-medium text-zinc-200">
                Title
                <input
                  value={reportTitle}
                  onChange={(event) => setReportTitle(event.target.value)}
                  minLength={3}
                  maxLength={120}
                  required
                  placeholder="Same chassis number"
                  className="mt-2 w-full rounded-xl border border-red-900/60 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-red-500"
                />
              </label>
              <label className="block text-sm font-medium text-zinc-200">
                Description
                <textarea
                  value={reportDescription}
                  onChange={(event) => setReportDescription(event.target.value)}
                  minLength={5}
                  maxLength={2000}
                  required
                  rows={4}
                  placeholder="I have a car with the same chassis number and proof that it is mine."
                  className="mt-2 w-full rounded-xl border border-red-900/60 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-red-500"
                />
              </label>
              <div>
                <label
                  htmlFor="report-proof-files"
                  className="block text-sm font-medium text-zinc-200"
                >
                  Photos or proof (optional)
                </label>
                <input
                  ref={proofInputRef}
                  id="report-proof-files"
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  multiple
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    if (files.length > 5) {
                      setError("Choose no more than 5 proof files.");
                      event.currentTarget.value = "";
                      return;
                    }
                    setError("");
                    setReportFiles(files);
                  }}
                  className="mt-2 block w-full cursor-pointer rounded-xl border border-red-900/60 bg-zinc-900 p-2 text-sm text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-red-900/50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-red-100 hover:file:bg-red-800/70"
                />
                <p className="mt-1 text-xs text-zinc-500">
                  Up to 5 image or PDF files, 10 MB each.
                </p>
                {reportFiles.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-zinc-400">
                    {reportFiles.map((file) => (
                      <li key={`${file.name}-${file.lastModified}`}>
                        {file.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {error && (
                <p role="alert" className="text-sm text-red-300">
                  {error}
                </p>
              )}
              <footer className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={working}
                  className="rounded-lg border border-red-700 bg-red-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {working ? "Submitting report…" : "Submit report"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {contactDialog && canContactOwner && contactPhone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close contact details"
            onClick={() => setContactDialog(null)}
            className="absolute inset-0 size-full"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-contact-title"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="owner-contact-title" className="font-semibold">
                Contact owner
              </h2>
              <button
                type="button"
                aria-label="Close contact details"
                onClick={() => setContactDialog(null)}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <div className="mt-4 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Showroom
              </p>
              <p className="mt-1 font-medium text-zinc-100">
                {vehicle.showroom}
              </p>
            </div>
            <div className="mt-3 flex items-center rounded-xl border border-zinc-700 bg-zinc-900">
              <a
                href={`tel:${contactPhone}`}
                className="min-w-0 flex-1 truncate px-4 py-3 font-medium text-accent"
              >
                {contactPhone}
              </a>
              <button
                type="button"
                onClick={() => void copyOwnerPhone()}
                aria-label="Copy phone number"
                title="Copy phone number"
                className="mr-2 rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                {phoneCopyStatus === "Phone number copied." ? (
                  <Check
                    aria-hidden="true"
                    className="size-4 text-emerald-400"
                  />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
            {phoneCopyStatus && (
              <output
                className={`mt-2 block text-xs ${
                  phoneCopyStatus === "Phone number copied."
                    ? "text-emerald-400"
                    : "text-red-300"
                }`}
              >
                {phoneCopyStatus}
              </output>
            )}
            {contactDialog === "request" && (
              <>
                {error && (
                  <p role="alert" className="mt-3 text-sm text-red-300">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void confirmSaleRequest()}
                  className="mt-3 w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:opacity-50"
                >
                  {working ? "Sending…" : "Request sale confirmation"}
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {preview && (
        <ImageLightbox
          images={preview.images}
          initialIndex={preview.initialIndex}
          onClose={() => setPreview(null)}
        />
      )}
    </main>
  );
}
