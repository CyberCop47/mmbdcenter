"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { useMemo, useRef, useState } from "react";
import type { VehicleImageSelection } from "@/components/dashboard/vehicle-image-upload";
import VehicleImageUpload from "@/components/dashboard/vehicle-image-upload";
import VehicleList from "@/components/homepage/vehicle-list";
import ImageLightbox from "@/components/universal/image-lightbox";
import {
  deleteUploadedMedia,
  uploadMediaFile,
} from "@/lib/client-media-upload";
import { getMediaUrl } from "@/lib/media-url";
import type { VehicleListing } from "@/lib/vehicle";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function DismissibleNotice({
  children,
  onDismiss,
  role,
  className,
}: {
  children: ReactNode;
  onDismiss: () => void;
  role: "alert" | "status";
  className: string;
}) {
  return (
    <div
      role={role}
      className={`flex items-start justify-between gap-3 rounded-xl p-3 text-sm ${className}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="shrink-0 rounded-md p-1 text-current/80 transition hover:bg-black/10 hover:text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

function isVehicleListing(value: unknown): value is VehicleListing {
  if (!isRecord(value)) return false;
  const validOwner =
    value.owner === null ||
    (isRecord(value.owner) &&
      typeof value.owner.id === "number" &&
      (typeof value.owner.name === "string" || value.owner.name === null) &&
      typeof value.owner.dealership === "string");
  return (
    typeof value.uid === "string" &&
    typeof value.id === "number" &&
    typeof value.brand === "string" &&
    typeof value.model === "string" &&
    typeof value.color === "string" &&
    typeof value.year === "number" &&
    typeof value.engineCc === "number" &&
    typeof value.auctionGrade === "string" &&
    typeof value.chassisNumber === "string" &&
    typeof value.price === "number" &&
    typeof value.mileage === "number" &&
    (typeof value.modeId === "number" || value.modeId === null) &&
    (value.mode === null ||
      (isRecord(value.mode) &&
        typeof value.mode.id === "number" &&
        typeof value.mode.name === "string")) &&
    (value.isPublic === undefined || typeof value.isPublic === "boolean") &&
    (value.contactOwner === undefined ||
      value.contactOwner === "ME" ||
      value.contactOwner === "OTHER") &&
    (value.privateOwnerPhone === undefined ||
      typeof value.privateOwnerPhone === "string" ||
      value.privateOwnerPhone === null) &&
    (value.description === undefined ||
      typeof value.description === "string") &&
    Array.isArray(value.images) &&
    value.images.every((image) => typeof image === "string") &&
    Array.isArray(value.originalImages) &&
    value.originalImages.every((image) => typeof image === "string") &&
    typeof value.showroom === "string" &&
    Array.isArray(value.auctionSheets) &&
    value.auctionSheets.every((image) => typeof image === "string") &&
    Array.isArray(value.auctionSheetOriginals) &&
    value.auctionSheetOriginals.every((image) => typeof image === "string") &&
    (typeof value.ownerId === "number" || value.ownerId === null) &&
    validOwner
  );
}

function VehicleForm({
  modes,
  minPrice,
  maxPrice,
  minMileage,
  maxMileage,
  onClose,
  onCreated,
  onDuplicate,
}: {
  modes: { id: number; name: string }[];
  minPrice: number;
  maxPrice: number;
  minMileage: number;
  maxMileage: number;
  onClose: () => void;
  onCreated: () => void;
  onDuplicate: (vehicle: VehicleListing, message: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedImages, setSelectedImages] = useState<VehicleImageSelection[]>(
    [],
  );
  const [selectedAuctionSheets, setSelectedAuctionSheets] = useState<
    VehicleImageSelection[]
  >([]);
  const [step, setStep] = useState<1 | 2>(1);
  const [isPublic, setIsPublic] = useState(true);
  const [contactOwner, setContactOwner] = useState<"ME" | "OTHER">("ME");
  const formRef = useRef<HTMLFormElement>(null);

  function validateVehicleDetails(form: HTMLFormElement) {
    if (!form.reportValidity()) return false;

    const requiredTextFields = [
      ["brand", "Brand"],
      ["model", "Model"],
      ["color", "Color"],
      ["auctionGrade", "Auction grade"],
      ["chassisNumber", "Chassis number"],
    ] as const;
    for (const [name, label] of requiredTextFields) {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement && !field.value.trim()) {
        setError(`${label}: Enter a value.`);
        field.focus();
        return false;
      }
    }

    if (!isPublic && contactOwner === "OTHER") {
      const showroom = form.elements.namedItem("showroom");
      if (showroom instanceof HTMLInputElement && !showroom.value.trim()) {
        setError("Owner’s showroom: Enter a showroom name.");
        showroom.focus();
        return false;
      }
      const phone = form.elements.namedItem("privateOwnerPhone");
      if (
        phone instanceof HTMLInputElement &&
        (!/^[+\d()\s.-]{7,30}$/.test(phone.value.trim()) ||
          phone.value.replace(/\D/g, "").length < 7)
      ) {
        setError("Owner’s phone number: Enter a valid phone number.");
        phone.focus();
        return false;
      }
    }

    if (selectedImages.length === 0) {
      setError("Vehicle photos: Upload at least one image.");
      return false;
    }

    setError(null);
    return true;
  }

  function goToAuctionSheetStep() {
    const form = formRef.current;
    if (!form || !validateVehicleDetails(form)) return;
    setStep(2);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (step === 1) {
      goToAuctionSheetStep();
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    if (selectedAuctionSheets.length === 0) {
      setError("Auction sheet: Upload at least one image.");
      return;
    }

    setSaving(true);
    setError(null);
    const uploadedUrls: string[] = [];
    try {
      const uploadSelection = async (selection: VehicleImageSelection[]) => {
        const displayUrls: string[] = [];
        const originalUrls: string[] = [];
        for (const image of selection) {
          if (image.croppedFile) {
            const displayUrl = await uploadMediaFile(image.croppedFile);
            uploadedUrls.push(displayUrl);
            displayUrls.push(displayUrl);
            const originalUrl = await uploadMediaFile(image.originalFile);
            uploadedUrls.push(originalUrl);
            originalUrls.push(originalUrl);
          } else {
            const url = await uploadMediaFile(image.originalFile);
            uploadedUrls.push(url);
            displayUrls.push(url);
            originalUrls.push(url);
          }
        }
        return { displayUrls, originalUrls };
      };

      const vehicleImages = await uploadSelection(selectedImages);
      const auctionSheetImages = await uploadSelection(selectedAuctionSheets);
      const fields = Object.fromEntries(formData.entries());
      const response = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          modeId: Number(fields.modeId),
          images: vehicleImages.displayUrls,
          originalImages: vehicleImages.originalUrls,
          auctionSheets: auctionSheetImages.displayUrls,
          auctionSheetOriginals: auctionSheetImages.originalUrls,
        }),
      });

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!isRecord(payload)) {
        throw new Error("The server returned an invalid response.");
      }

      if (
        response.status === 409 &&
        isVehicleListing(payload.existingVehicle)
      ) {
        try {
          await deleteUploadedMedia(uploadedUrls);
          uploadedUrls.length = 0;
        } catch (cleanupError) {
          console.error(
            "Could not clean up duplicate vehicle uploads",
            cleanupError,
          );
        }
        onDuplicate(
          payload.existingVehicle,
          typeof payload.error === "string"
            ? payload.error
            : "A vehicle with this chassis number already exists.",
        );
        return;
      }

      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "Could not create vehicle listing.",
        );
      }

      if (!isVehicleListing(payload.vehicle)) {
        throw new Error("The server returned an invalid vehicle listing.");
      }

      form.reset();
      onCreated();
    } catch (submitError) {
      if (uploadedUrls.length > 0) {
        try {
          await deleteUploadedMedia(uploadedUrls);
        } catch (cleanupError) {
          console.error(
            "Could not clean up vehicle media uploads",
            cleanupError,
          );
        }
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not create vehicle listing.",
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15";
  const fields = [
    { name: "brand", label: "Brand", placeholder: "Toyota", maxLength: 80 },
    { name: "model", label: "Model", placeholder: "Prius", maxLength: 100 },
    {
      name: "color",
      label: "Color",
      placeholder: "White",
      maxLength: 60,
    },
    {
      name: "auctionGrade",
      label: "Auction grade",
      placeholder: "4.5",
      maxLength: 30,
    },
    {
      name: "chassisNumber",
      label: "Chassis number",
      placeholder: "ZVW50-1234567",
      maxLength: 80,
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Close add vehicle form"
        onClick={onClose}
        disabled={saving}
        className="absolute inset-0 size-full cursor-default disabled:cursor-wait"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-vehicle-title"
        className="relative z-10 max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl sm:p-7"
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-accent">
              Step {step} of 2 ·{" "}
              {step === 1 ? "Vehicle details" : "Auction sheet"}
            </p>
            <h2
              id="add-vehicle-title"
              className="mt-1 text-xl font-semibold text-zinc-100"
            >
              Add a vehicle
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close add vehicle form"
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <form
          ref={formRef}
          noValidate
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <fieldset hidden={step !== 1} className="space-y-5 border-0 p-0">
            <legend className="sr-only">Vehicle details and photos</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <label
                  key={field.name}
                  className={`block text-sm font-medium text-zinc-300 ${
                    field.name === "chassisNumber" ? "sm:col-span-2" : ""
                  }`}
                >
                  {field.label}
                  <input
                    required={step === 1}
                    name={field.name}
                    type="text"
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                    className={inputClass}
                  />
                </label>
              ))}
              <label className="block text-sm font-medium text-zinc-300">
                Year
                <input
                  required={step === 1}
                  name="year"
                  type="number"
                  min="1950"
                  max={new Date().getFullYear() + 1}
                  step="1"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-medium text-zinc-300">
                Engine capacity (CC)
                <input
                  required={step === 1}
                  name="engineCc"
                  type="number"
                  min="0"
                  max="20000"
                  step="1"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-medium text-zinc-300">
                Price (BDT)
                <input
                  required={step === 1}
                  name="price"
                  type="number"
                  min={minPrice}
                  max={maxPrice}
                  step="1"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-medium text-zinc-300">
                Mileage (km)
                <input
                  required={step === 1}
                  name="mileage"
                  type="number"
                  min={minMileage}
                  max={maxMileage}
                  step="1"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-medium text-zinc-300">
                Mode
                <select
                  name="modeId"
                  required={step === 1}
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="" disabled>
                    Select vehicle mode
                  </option>
                  {modes.map((mode) => (
                    <option key={mode.id} value={mode.id}>
                      {mode.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-zinc-300 sm:col-span-2">
                Listing visibility
                <select
                  name="isPublic"
                  defaultValue="true"
                  onChange={(event) => {
                    const nextIsPublic = event.target.value === "true";
                    setIsPublic(nextIsPublic);
                    if (nextIsPublic) setContactOwner("ME");
                  }}
                  className={inputClass}
                >
                  <option value="true">Public listing</option>
                  <option value="false">Private to me</option>
                </select>
                <span className="mt-1 block text-xs text-zinc-500">
                  Private listings are visible only to you and administrators.
                </span>
              </label>
              {!isPublic && (
                <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 sm:col-span-2">
                  <label className="block text-sm font-medium text-zinc-300">
                    Who owns this vehicle?
                    <select
                      name="contactOwner"
                      value={contactOwner}
                      onChange={(event) =>
                        setContactOwner(
                          event.target.value === "OTHER" ? "OTHER" : "ME",
                        )
                      }
                      required
                      className={inputClass}
                    >
                      <option value="ME">Me</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </label>
                  {contactOwner === "OTHER" && (
                    <>
                      <label className="block text-sm font-medium text-zinc-300">
                        Owner’s showroom
                        <input
                          name="showroom"
                          type="text"
                          maxLength={120}
                          required
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-sm font-medium text-zinc-300">
                        Owner’s phone number
                        <input
                          name="privateOwnerPhone"
                          type="tel"
                          maxLength={30}
                          required
                          className={inputClass}
                        />
                      </label>
                    </>
                  )}
                </section>
              )}
              <label className="block text-sm font-medium text-zinc-300 sm:col-span-2">
                Description (optional)
                <textarea
                  name="description"
                  maxLength={2000}
                  rows={4}
                  placeholder="Additional details about this vehicle"
                  className={inputClass}
                />
              </label>
            </div>

            <VehicleImageUpload
              kind="vehicle"
              label="Vehicle photos (at least 1)"
              images={selectedImages}
              onChange={(images) => {
                setSelectedImages(images);
                setError(null);
              }}
              maxImages={20}
            />
          </fieldset>

          <fieldset hidden={step !== 2} className="space-y-5 border-0 p-0">
            <legend className="sr-only">Auction sheet uploads</legend>
            <VehicleImageUpload
              kind="auction-sheet"
              label="Auction sheet pages (at least 1)"
              images={selectedAuctionSheets}
              onChange={(images) => {
                setSelectedAuctionSheets(images);
                setError(null);
              }}
            />
          </fieldset>

          {error && (
            <DismissibleNotice
              role="alert"
              onDismiss={() => setError(null)}
              className="border border-red-800/60 bg-red-950/40 text-red-200"
            >
              <span className="flex items-start gap-2">
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                {error}
              </span>
            </DismissibleNotice>
          )}

          <footer className="flex flex-col-reverse gap-3 border-t border-zinc-800 pt-4 sm:flex-row sm:justify-end">
            {step === 2 && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50 sm:mr-auto"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type={step === 1 ? "button" : "submit"}
              onClick={step === 1 ? goToAuctionSheetStep : undefined}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : step === 1 ? (
                <ArrowRight aria-hidden="true" className="size-4" />
              ) : (
                <Plus aria-hidden="true" className="size-4" />
              )}
              {saving ? "Adding vehicle…" : step === 1 ? "Next" : "Add vehicle"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function EditVehicleForm({
  vehicle,
  accountDealership,
  modes,
  minPrice,
  maxPrice,
  minMileage,
  maxMileage,
  onClose,
  onSaved,
}: {
  vehicle: VehicleListing;
  accountDealership: string;
  modes: { id: number; name: string }[];
  minPrice: number;
  maxPrice: number;
  minMileage: number;
  maxMileage: number;
  onClose: () => void;
  onSaved: (cleanupWarning?: string) => void;
}) {
  const [images, setImages] = useState(vehicle.images);
  const [newImages, setNewImages] = useState<VehicleImageSelection[]>([]);
  const [isPublic, setIsPublic] = useState(vehicle.isPublic !== false);
  const [contactOwner, setContactOwner] = useState<"ME" | "OTHER">(
    vehicle.contactOwner ?? "ME",
  );
  const [showroom, setShowroom] = useState(vehicle.showroom);
  const [publishWarningOpen, setPublishWarningOpen] = useState(false);
  const [privateOwnerPhone, setPrivateOwnerPhone] = useState(
    vehicle.privateOwnerPhone ?? "",
  );
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const publicShowroom = vehicle.owner?.dealership.trim() || vehicle.showroom;

  function updateVisibility(nextIsPublic: boolean) {
    setIsPublic(nextIsPublic);
    setContactOwner("ME");
    setPrivateOwnerPhone("");
    setShowroom(nextIsPublic ? publicShowroom : accountDealership);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (images.length + newImages.length === 0) {
      setError("Keep at least one vehicle photo.");
      return;
    }
    if (images.length + newImages.length > 20) {
      setError("A vehicle can have at most 20 photos.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    const uploadedUrls: string[] = [];
    try {
      const newDisplayImages: string[] = [];
      const newOriginalImages: string[] = [];
      for (const image of newImages) {
        if (image.croppedFile) {
          const displayUrl = await uploadMediaFile(image.croppedFile);
          uploadedUrls.push(displayUrl);
          newDisplayImages.push(displayUrl);

          const originalUrl = await uploadMediaFile(image.originalFile);
          uploadedUrls.push(originalUrl);
          newOriginalImages.push(originalUrl);
        } else {
          const url = await uploadMediaFile(image.originalFile);
          uploadedUrls.push(url);
          newDisplayImages.push(url);
          newOriginalImages.push(url);
        }
      }

      const response = await fetch(`/api/vehicles/${vehicle.uid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: String(formData.get("brand") ?? ""),
          model: String(formData.get("model") ?? ""),
          color: String(formData.get("color") ?? ""),
          year: Number(formData.get("year")),
          engineCc: Number(formData.get("engineCc")),
          auctionGrade: String(formData.get("auctionGrade") ?? ""),
          chassisNumber: String(formData.get("chassisNumber") ?? ""),
          price: Number(formData.get("price")),
          mileage: Number(formData.get("mileage")),
          modeId: Number(formData.get("modeId")),
          isPublic,
          contactOwner,
          privateOwnerPhone,
          description: String(formData.get("description") ?? ""),
          showroom: String(formData.get("showroom") ?? showroom),
          images: [...images, ...newDisplayImages],
          originalImages: [
            ...images.map(
              (image) =>
                vehicle.originalImages[vehicle.images.indexOf(image)] ?? image,
            ),
            ...newOriginalImages,
          ],
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Could not update vehicle.";
        throw new Error(message);
      }
      uploadedUrls.length = 0;
      onSaved(
        isRecord(result) && typeof result.cleanupWarning === "string"
          ? result.cleanupWarning
          : undefined,
      );
    } catch (submitError) {
      if (uploadedUrls.length > 0) {
        try {
          await deleteUploadedMedia(uploadedUrls);
        } catch (cleanupError) {
          console.error(
            "Could not clean up vehicle edit uploads",
            cleanupError,
          );
        }
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not update vehicle.",
      );
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    ["brand", "Brand", vehicle.brand],
    ["model", "Model", vehicle.model],
    ["color", "Color", vehicle.color],
    ["year", "Year", vehicle.year],
    ["engineCc", "Engine capacity (CC)", vehicle.engineCc],
    ["auctionGrade", "Auction grade", vehicle.auctionGrade],
    ["chassisNumber", "Chassis number", vehicle.chassisNumber],
    ["price", "Price (BDT)", vehicle.price],
    ["mileage", "Mileage (km)", vehicle.mileage],
  ] as const;
  const inputClass =
    "mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-accent";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <button
        type="button"
        aria-label="Close vehicle editor"
        onClick={onClose}
        disabled={saving}
        className="absolute inset-0 size-full"
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Edit vehicle</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Select a photo to make it the primary image.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close vehicle editor"
            onClick={onClose}
            disabled={saving}
            className="shrink-0 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, value]) => (
            <label key={name} className="text-sm text-zinc-300">
              {label}
              <input
                name={name}
                type={
                  ["year", "engineCc", "price", "mileage"].includes(name)
                    ? "number"
                    : "text"
                }
                min={
                  name === "price"
                    ? minPrice
                    : name === "mileage"
                      ? minMileage
                      : undefined
                }
                max={
                  name === "price"
                    ? maxPrice
                    : name === "mileage"
                      ? maxMileage
                      : undefined
                }
                defaultValue={value}
                required
                className={inputClass}
              />
            </label>
          ))}
          <label className="text-sm text-zinc-300">
            Mode
            <select
              name="modeId"
              defaultValue={vehicle.modeId?.toString() ?? ""}
              required
              className={inputClass}
            >
              {vehicle.modeId === null && (
                <option value="" disabled>
                  UNSPECIFIED — select a mode
                </option>
              )}
              {modes.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.name}
                </option>
              ))}
            </select>
            {vehicle.modeId === null && (
              <span className="mt-1 block text-xs font-medium text-red-400">
                This vehicle needs a valid mode before it appears in public
                inventory.
              </span>
            )}
          </label>
          <label className="text-sm text-zinc-300">
            Listing visibility
            <select
              name="isPublic"
              value={String(isPublic)}
              onChange={(event) => {
                const nextIsPublic = event.target.value === "true";
                if (nextIsPublic && !isPublic && contactOwner === "OTHER") {
                  setPublishWarningOpen(true);
                  return;
                }
                updateVisibility(nextIsPublic);
              }}
              className={inputClass}
            >
              <option value="true">Public listing</option>
              <option value="false">Private to me</option>
            </select>
          </label>
          {isPublic ? (
            <label className="text-sm text-zinc-300">
              Showroom (listing owner’s account)
              <input
                name="showroom"
                value={publicShowroom}
                readOnly
                className={inputClass}
              />
            </label>
          ) : (
            <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 sm:col-span-2">
              <label className="block text-sm text-zinc-300">
                Who owns this vehicle?
                <select
                  name="contactOwner"
                  value={contactOwner}
                  onChange={(event) => {
                    const nextOwner =
                      event.target.value === "OTHER" ? "OTHER" : "ME";
                    setContactOwner(nextOwner);
                    if (nextOwner === "ME") {
                      setPrivateOwnerPhone("");
                      setShowroom(accountDealership);
                    }
                  }}
                  required
                  className={inputClass}
                >
                  <option value="ME">Me</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
              {contactOwner === "OTHER" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm text-zinc-300">
                    Owner’s showroom
                    <input
                      name="showroom"
                      value={showroom}
                      onChange={(event) => setShowroom(event.target.value)}
                      maxLength={120}
                      required
                      className={inputClass}
                    />
                  </label>
                  <label className="block text-sm text-zinc-300">
                    Owner’s phone number
                    <input
                      name="privateOwnerPhone"
                      type="tel"
                      value={privateOwnerPhone}
                      onChange={(event) =>
                        setPrivateOwnerPhone(event.target.value)
                      }
                      maxLength={30}
                      required
                      className={inputClass}
                    />
                  </label>
                </div>
              )}
            </section>
          )}
        </div>
        <label className="block text-sm text-zinc-300">
          Description (optional)
          <textarea
            name="description"
            defaultValue={vehicle.description ?? ""}
            maxLength={2000}
            rows={4}
            className={inputClass}
          />
        </label>
        <div className="min-w-0 max-w-full space-y-3 overflow-hidden">
          <div className="flex w-full min-w-0 max-w-full touch-pan-x gap-2 overflow-x-auto overflow-y-hidden pb-1">
            {images.map((image, index) => (
              <div
                key={image}
                className={`relative size-20 shrink-0 overflow-hidden rounded-lg border ${
                  index === 0 ? "border-accent" : "border-zinc-700"
                }`}
              >
                <button
                  type="button"
                  aria-label={`Preview vehicle image ${index + 1}`}
                  onClick={() => setPreviewIndex(index)}
                  className="size-full cursor-zoom-in"
                >
                  <Image
                    src={getMediaUrl(image, "thumbnail")}
                    alt={`Vehicle image ${index + 1}`}
                    width={80}
                    height={80}
                    unoptimized
                    className="size-full object-cover"
                  />
                </button>
                <button
                  type="button"
                  aria-pressed={index === 0}
                  aria-label={
                    index === 0
                      ? "Main image"
                      : `Set vehicle image ${index + 1} as main image`
                  }
                  title={index === 0 ? "Main image" : "Set as main image"}
                  onClick={() =>
                    setImages((current) => [
                      image,
                      ...current.filter((entry) => entry !== image),
                    ])
                  }
                  className="absolute inset-x-0 bottom-0 flex cursor-pointer items-center justify-center gap-1 bg-black/75 py-1 text-[10px] text-white"
                >
                  <Star
                    aria-hidden="true"
                    className="size-3"
                    fill={index === 0 ? "currentColor" : "none"}
                  />
                  {index === 0 ? "Main" : "Set main"}
                </button>
                <button
                  type="button"
                  aria-label={`Remove vehicle image ${index + 1}`}
                  title="Remove photo"
                  onClick={() =>
                    setImages((current) =>
                      current.filter((entry) => entry !== image),
                    )
                  }
                  className="absolute right-1 top-1 rounded-full bg-black/80 p-1 text-white transition hover:bg-red-700"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
          {images.length < 20 ? (
            <VehicleImageUpload
              kind="vehicle-addition"
              label="Add vehicle photos"
              description="New photos will be added to the listing. Use the existing thumbnails above to change the main photo."
              images={newImages}
              onChange={setNewImages}
              maxImages={20 - images.length}
            />
          ) : (
            <p className="text-xs text-zinc-500">
              This vehicle has reached the 20-photo limit.
            </p>
          )}
        </div>
        {previewIndex !== null && images[previewIndex] && (
          <ImageLightbox
            images={images.map((src, index) => ({
              src,
              alt: `${vehicle.brand} ${vehicle.model}, photo ${index + 1}`,
            }))}
            initialIndex={previewIndex}
            onClose={() => setPreviewIndex(null)}
          />
        )}
        {error && (
          <DismissibleNotice
            role="alert"
            onDismiss={() => setError("")}
            className="border border-red-800/60 bg-red-950/40 text-red-200"
          >
            {error}
          </DismissibleNotice>
        )}
        <footer className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </footer>
      </form>
      {publishWarningOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <button
            type="button"
            aria-label="Cancel publishing"
            onClick={() => setPublishWarningOpen(false)}
            className="absolute inset-0 size-full"
          />
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="publish-vehicle-warning-title"
            aria-describedby="publish-vehicle-warning-description"
            className="relative z-10 w-full max-w-md rounded-2xl border border-amber-700/60 bg-zinc-950 p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-amber-400"
              />
              <div>
                <h2
                  id="publish-vehicle-warning-title"
                  className="font-semibold text-zinc-100"
                >
                  Publish this vehicle?
                </h2>
                <p
                  id="publish-vehicle-warning-description"
                  className="mt-2 text-sm leading-6 text-zinc-300"
                >
                  This vehicle is marked as belonging to someone else.
                  Publishing it will transfer ownership to your account and use
                  your account showroom and contact information.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPublishWarningOpen(false)}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Keep private
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublishWarningOpen(false);
                  updateVisibility(true);
                }}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-accent/90"
              >
                Publish and transfer
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default function VehicleManagementPanel({
  initialVehicles,
  showrooms,
  modes,
  ranges,
  isAdmin,
  accountDealership,
}: {
  initialVehicles: VehicleListing[];
  showrooms: string[];
  modes: { id: number; name: string }[];
  ranges: {
    minPrice: number;
    maxPrice: number;
    minMileage: number;
    maxMileage: number;
  };
  isAdmin: boolean;
  accountDealership: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [showroom, setShowroom] = useState("");
  const [listingFilter, setListingFilter] = useState<
    "ALL" | "PRIVATE" | "PUBLIC"
  >("ALL");
  const [isAdding, setIsAdding] = useState(false);
  const [duplicateNotice, setDuplicateNotice] = useState<string | undefined>();
  const [duplicateVehicle, setDuplicateVehicle] =
    useState<VehicleListing | null>(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [editingVehicle, setEditingVehicle] = useState<VehicleListing | null>(
    null,
  );
  const [deletingVehicle, setDeletingVehicle] = useState<VehicleListing | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const visibleVehicles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const filteredVehicles = initialVehicles.filter((vehicle) => {
      const matchesSearch =
        !query ||
        [
          vehicle.brand,
          vehicle.model,
          vehicle.chassisNumber,
          vehicle.showroom,
        ].some((value) => value.toLocaleLowerCase().includes(query)) ||
        String(vehicle.serialNumber ?? "").includes(query);
      const matchesShowroom = showroom === "" || vehicle.showroom === showroom;
      const matchesListing =
        listingFilter === "ALL" ||
        (listingFilter === "PRIVATE"
          ? vehicle.isPublic === false
          : vehicle.isPublic !== false);
      return matchesSearch && matchesShowroom && matchesListing;
    });
    if (listingFilter === "ALL") {
      filteredVehicles.sort(
        (first, second) =>
          Number(first.isPublic !== false) - Number(second.isPublic !== false),
      );
    }
    return filteredVehicles;
  }, [initialVehicles, listingFilter, search, showroom]);
  const hasActiveFilters =
    search.trim() !== "" || showroom !== "" || listingFilter !== "ALL";

  function handleCreated() {
    setIsAdding(false);
    setSuccessMessage("Vehicle added to the inventory.");
    router.refresh();
  }

  async function handleDeleteVehicle() {
    if (!deletingVehicle) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/vehicles/${deletingVehicle.uid}`, {
        method: "DELETE",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setDeleteError(
          isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Could not remove vehicle.",
        );
        return;
      }
      setDeletingVehicle(null);
      const cleanupWarning =
        isRecord(result) && typeof result.cleanupWarning === "string"
          ? result.cleanupWarning
          : null;
      setSuccessMessage(
        cleanupWarning ??
          (isRecord(result) && result.permanentlyDeleted === true
            ? "Vehicle permanently deleted."
            : "Vehicle deleted."),
      );
      router.refresh();
    } catch {
      setDeleteError("Could not reach the server. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleRelistVehicle(vehicle: VehicleListing) {
    setActionError("");
    try {
      const response = await fetch(`/api/vehicles/${vehicle.uid}/relist`, {
        method: "POST",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setActionError(
          isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Could not relist vehicle.",
        );
        return;
      }
      setSuccessMessage("Vehicle relisted and available for editing.");
      router.refresh();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    }
  }

  return (
    <section
      className="mx-auto max-w-6xl space-y-6"
      style={{ fontFamily: "var(--font-red-rose-face)" }}
    >
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">Inventory</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Manage cars
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Add and browse vehicle listings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSuccessMessage("");
            setIsAdding(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add a car
        </button>
      </header>

      {successMessage && (
        <DismissibleNotice
          role="status"
          onDismiss={() => setSuccessMessage("")}
          className="border border-emerald-800/50 bg-emerald-950/30 text-emerald-200"
        >
          {successMessage}
        </DismissibleNotice>
      )}
      {actionError && (
        <DismissibleNotice
          role="alert"
          onDismiss={() => setActionError("")}
          className="border border-red-900/60 bg-red-950/30 text-red-200"
        >
          {actionError}
        </DismissibleNotice>
      )}
      {duplicateNotice && duplicateVehicle && (
        <DismissibleNotice
          role="alert"
          onDismiss={() => {
            setDuplicateNotice(undefined);
            setDuplicateVehicle(null);
          }}
          className="border border-amber-800/60 bg-amber-950/30 text-amber-200"
        >
          {duplicateNotice}{" "}
          <button
            type="button"
            onClick={() => router.push(`/vehicles/${duplicateVehicle.uid}`)}
            className="underline underline-offset-2"
          >
            View existing listing
          </button>
        </DismissibleNotice>
      )}

      <section className="flex h-[min(68vh,48rem)] min-h-[26rem] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
        <VehicleList
          vehicles={visibleVehicles}
          onSelect={(vehicle) => router.push(`/vehicles/${vehicle.uid}`)}
          rowActions={(vehicle) => (
            <div className="flex justify-center gap-1">
              {vehicle.isRemoved && !vehicle.isSold && isAdmin && (
                <button
                  type="button"
                  aria-label={`Restore ${vehicle.brand} ${vehicle.model}`}
                  title="Restore removed vehicle to public listings"
                  onClick={() => void handleRelistVehicle(vehicle)}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-accent"
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                </button>
              )}
              {vehicle.isRemoved && !vehicle.isSold && !isAdmin && (
                <span className="self-center text-xs text-zinc-500">
                  Removed
                </span>
              )}
              {vehicle.isSold && !vehicle.isRemoved && (
                <button
                  type="button"
                  aria-label={`Relist ${vehicle.brand} ${vehicle.model}`}
                  title="Relist vehicle to edit it or return it to public listings"
                  onClick={() => void handleRelistVehicle(vehicle)}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-accent flex justify-center items-center"
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                </button>
              )}
              <button
                type="button"
                aria-label={`Edit ${vehicle.brand} ${vehicle.model}`}
                title="Edit vehicle"
                disabled={vehicle.isSold || vehicle.isRemoved}
                onClick={() => setEditingVehicle(vehicle)}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-accent disabled:opacity-40 flex justify-center items-center"
              >
                <Pencil aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`Permanently delete ${vehicle.brand} ${vehicle.model}`}
                title="Permanently delete vehicle"
                onClick={() => {
                  setDeleteError("");
                  setDeletingVehicle(vehicle);
                }}
                className="rounded-lg p-2 text-zinc-400 hover:bg-red-950 hover:text-red-300 disabled:opacity-40 flex justify-center items-center"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
          emptyMessage={
            hasActiveFilters
              ? "No vehicles match this search."
              : "No vehicles have been added yet."
          }
          emptyDescription={
            hasActiveFilters
              ? "Try changing your search, showroom, or listing filter."
              : "Create a listing"
          }
          toolbarStart={
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              {isAdmin && (
                <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-300 px-3 text-sm text-zinc-400">
                  <SlidersHorizontal
                    aria-hidden="true"
                    className="size-4 text-accent"
                  />
                  <span className="sr-only">Filter cars by showroom</span>
                  <select
                    value={showroom}
                    onChange={(event) => setShowroom(event.target.value)}
                    className="min-h-10 max-w-44 bg-transparent pr-2 text-zinc-200 outline-none"
                  >
                    <option value="" className="bg-zinc-900">
                      All showrooms
                    </option>
                    {showrooms.map((name) => (
                      <option key={name} value={name} className="bg-zinc-900">
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-300">
                <span className="sr-only">Filter by listing visibility</span>
                <select
                  value={listingFilter}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (
                      value === "ALL" ||
                      value === "PRIVATE" ||
                      value === "PUBLIC"
                    ) {
                      setListingFilter(value);
                    }
                  }}
                  className="min-h-10 bg-transparent pr-2 outline-none"
                >
                  <option value="ALL" className="bg-zinc-900">
                    All listings
                  </option>
                  <option value="PRIVATE" className="bg-zinc-900">
                    Private listings
                  </option>
                  <option value="PUBLIC" className="bg-zinc-900">
                    Public listings
                  </option>
                </select>
              </label>
              <label className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search"
                  className="w-full min-w-40 rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-accent/70"
                />
              </label>
            </div>
          }
        />
      </section>

      {isAdding && (
        <VehicleForm
          modes={modes}
          {...ranges}
          onClose={() => setIsAdding(false)}
          onCreated={handleCreated}
          onDuplicate={(vehicle, message) => {
            setIsAdding(false);
            setDuplicateNotice(message);
            setDuplicateVehicle(vehicle);
          }}
        />
      )}
      {editingVehicle && (
        <EditVehicleForm
          vehicle={editingVehicle}
          accountDealership={accountDealership}
          modes={modes}
          {...ranges}
          onClose={() => setEditingVehicle(null)}
          onSaved={(cleanupWarning) => {
            setEditingVehicle(null);
            setSuccessMessage(
              cleanupWarning
                ? `Vehicle updated. ${cleanupWarning}`
                : "Vehicle updated.",
            );
            router.refresh();
          }}
        />
      )}
      {deletingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <button
            type="button"
            aria-label="Close delete confirmation"
            onClick={() => setDeletingVehicle(null)}
            disabled={deleting}
            className="absolute inset-0 size-full"
          />
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-vehicle-title"
            className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-zinc-700 bg-zinc-950 p-5"
          >
            <header className="flex items-start justify-between gap-4">
              <h2 id="delete-vehicle-title" className="text-lg font-semibold">
                Permanently delete this vehicle?
              </h2>
              <button
                type="button"
                aria-label="Close delete confirmation"
                onClick={() => setDeletingVehicle(null)}
                disabled={deleting}
                className="shrink-0 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </header>
            <p className="text-sm leading-6 text-zinc-400">
              {deletingVehicle.brand} {deletingVehicle.model} and its attached
              reports and sale requests will be permanently deleted from the
              database. This cannot be undone.
            </p>
            {deleteError && (
              <DismissibleNotice
                role="alert"
                onDismiss={() => setDeleteError("")}
                className="border border-red-800/60 bg-red-950/40 text-red-200"
              >
                {deleteError}
              </DismissibleNotice>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingVehicle(null)}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteVehicle()}
                className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
