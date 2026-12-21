"use client";

import { ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { useSiteBranding } from "@/components/universal/site-branding-provider";
import { deleteUploadedBlobs, uploadBlobFile } from "@/lib/client-blob-upload";
import type {
  PublicSiteSettings,
  VehicleModeOption,
} from "@/lib/site-config-types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSettings(value: unknown): PublicSiteSettings | null {
  if (!isRecord(value)) return null;
  return typeof value.siteName === "string" &&
    (typeof value.logoUrl === "string" || value.logoUrl === null) &&
    typeof value.minPrice === "number" &&
    typeof value.maxPrice === "number" &&
    typeof value.minMileage === "number" &&
    typeof value.maxMileage === "number"
    ? {
        siteName: value.siteName,
        logoUrl: value.logoUrl,
        minPrice: value.minPrice,
        maxPrice: value.maxPrice,
        minMileage: value.minMileage,
        maxMileage: value.maxMileage,
      }
    : null;
}

function parseModes(value: unknown): VehicleModeOption[] | null {
  if (!Array.isArray(value)) return null;
  const modes = value.filter(
    (mode): mode is VehicleModeOption =>
      isRecord(mode) &&
      typeof mode.id === "number" &&
      typeof mode.name === "string",
  );
  return modes.length === value.length ? modes : null;
}

export default function SiteSettingsPanel({ userId }: { userId: number }) {
  const router = useRouter();
  const { refresh: refreshBranding } = useSiteBranding();
  const [settings, setSettings] = useState<PublicSiteSettings | null>(null);
  const [modes, setModes] = useState<VehicleModeOption[]>([]);
  const [siteName, setSiteName] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minMileage, setMinMileage] = useState("");
  const [maxMileage, setMaxMileage] = useState("");
  const [newMode, setNewMode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [logoFile]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/site-settings", {
        cache: "no-store",
      });
      const payload: unknown = await response.json();
      const parsedSettings =
        isRecord(payload) && parseSettings(payload.settings);
      const parsedModes = isRecord(payload) && parseModes(payload.modes);
      if (!response.ok || !parsedSettings || !parsedModes) {
        throw new Error(
          isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "Could not load website settings.",
        );
      }

      setSettings(parsedSettings);
      setSiteName(parsedSettings.siteName);
      setLogoRemoved(false);
      setMinPrice(String(parsedSettings.minPrice));
      setMaxPrice(String(parsedSettings.maxPrice));
      setMinMileage(String(parsedSettings.minMileage));
      setMaxMileage(String(parsedSettings.maxMileage));
      setModes(parsedModes);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load website settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const numberValue = (value: string) =>
      /^\d+$/.test(value) ? Number(value) : Number.NaN;
    const parsedMinPrice = numberValue(minPrice);
    const parsedMaxPrice = numberValue(maxPrice);
    const parsedMinMileage = numberValue(minMileage);
    const parsedMaxMileage = numberValue(maxMileage);
    if (
      !Number.isSafeInteger(parsedMinPrice) ||
      !Number.isSafeInteger(parsedMaxPrice) ||
      parsedMinPrice >= parsedMaxPrice ||
      !Number.isSafeInteger(parsedMinMileage) ||
      !Number.isSafeInteger(parsedMaxMileage) ||
      parsedMinMileage >= parsedMaxMileage
    ) {
      setError("Enter valid minimum and maximum values for both ranges.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    let uploadedLogo: string | null = null;
    try {
      if (logoFile) {
        uploadedLogo = await uploadBlobFile(logoFile, userId, "site-logo");
      }
      const response = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName,
          logoUrl: uploadedLogo ?? (logoRemoved ? null : settings?.logoUrl),
          minPrice: parsedMinPrice,
          maxPrice: parsedMaxPrice,
          minMileage: parsedMinMileage,
          maxMileage: parsedMaxMileage,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "Could not save website settings.",
        );
      }
      if (uploadedLogo) setLogoFile(null);
      setLogoRemoved(false);
      setNotice(
        isRecord(payload) && typeof payload.cleanupWarning === "string"
          ? `Settings saved. ${payload.cleanupWarning}`
          : "Website settings saved.",
      );
      await Promise.all([refreshBranding(), loadSettings()]);
      router.refresh();
    } catch (saveError) {
      if (uploadedLogo) {
        try {
          await deleteUploadedBlobs([uploadedLogo]);
        } catch (cleanupError) {
          console.error(
            "Could not clean up an unused logo upload",
            cleanupError,
          );
        }
      }
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save website settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function addMode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newMode.trim();
    if (!name || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/vehicle-modes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const payload: unknown = await response.json();
      if (!response.ok || !isRecord(payload) || !isRecord(payload.mode)) {
        throw new Error(
          isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "Could not add vehicle mode.",
        );
      }
      const modeId = payload.mode.id;
      const modeName = payload.mode.name;
      if (typeof modeId !== "number" || typeof modeName !== "string") {
        throw new Error("The server returned an invalid vehicle mode.");
      }
      setModes((current) =>
        [...current, { id: modeId, name: modeName }].sort((first, second) =>
          first.name.localeCompare(second.name),
        ),
      );
      setNewMode("");
      setNotice("Vehicle mode added.");
      router.refresh();
    } catch (addError) {
      setError(
        addError instanceof Error
          ? addError.message
          : "Could not add vehicle mode.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeMode(mode: VehicleModeOption) {
    if (saving) return;
    const confirmed = window.confirm(
      `Remove “${mode.name}”? Cars using it will become UNSPECIFIED and be hidden from public inventory until their owner selects an available mode.`,
    );
    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/vehicle-modes/${mode.id}`, {
        method: "DELETE",
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "Could not remove vehicle mode.",
        );
      }
      const affected =
        isRecord(payload) && typeof payload.affectedVehicles === "number"
          ? payload.affectedVehicles
          : 0;
      setModes((current) => current.filter((entry) => entry.id !== mode.id));
      setNotice(
        affected
          ? `Mode removed. ${affected} ${affected === 1 ? "car is" : "cars are"} now marked UNSPECIFIED and hidden from public inventory.`
          : "Vehicle mode removed.",
      );
      router.refresh();
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Could not remove vehicle mode.",
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-accent";

  if (loading) {
    return <p className="text-sm text-zinc-400">Loading website settings…</p>;
  }
  if (!settings) {
    return (
      <p role="alert" className="text-sm text-red-300">
        {error || "Website settings are unavailable."}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-accent">Administration</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Website settings
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Update site branding, search bounds, and available vehicle modes.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <output className="block rounded-xl border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">
          {notice}
        </output>
      )}

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Branding and filter ranges</h2>
        <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
          <label className="block text-sm text-zinc-300">
            Website name
            <input
              value={siteName}
              onChange={(event) => setSiteName(event.target.value)}
              maxLength={80}
              required
              className={inputClass}
            />
          </label>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex size-20 items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 p-2">
              <Image
                src={
                  logoFile
                    ? (logoPreviewUrl ?? "/logo.svg")
                    : logoRemoved
                      ? "/logo.svg"
                      : (settings.logoUrl ?? "/logo.svg")
                }
                alt="Website logo preview"
                width={80}
                height={80}
                unoptimized
                className="size-full object-contain"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-800">
                <ImagePlus aria-hidden="true" className="size-4" />
                Choose logo
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    setLogoFile(event.target.files?.[0] ?? null);
                    setLogoRemoved(false);
                    event.target.value = "";
                  }}
                />
              </label>
              {(settings.logoUrl || logoFile) && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoFile(null);
                    setLogoRemoved(true);
                  }}
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
                >
                  Use default logo
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["Minimum price (BDT)", minPrice, setMinPrice],
                ["Maximum price (BDT)", maxPrice, setMaxPrice],
                ["Minimum mileage (km)", minMileage, setMinMileage],
                ["Maximum mileage (km)", maxMileage, setMaxMileage],
              ] as const
            ).map(([label, value, setValue]) => (
              <label key={label} className="text-sm text-zinc-300">
                {label}
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  required
                  className={inputClass}
                />
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save aria-hidden="true" className="size-4" />
            {saving ? "Saving…" : "Save website settings"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Vehicle modes</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Each car uses one mode. Removing a mode marks its cars UNSPECIFIED and
          hides them from public inventory until their owner updates them.
        </p>
        <ul className="mt-4 divide-y divide-zinc-800">
          {modes.map((mode) => (
            <li
              key={mode.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-0"
            >
              <span className="text-sm text-zinc-200">{mode.name}</span>
              <button
                type="button"
                disabled={saving || modes.length <= 1}
                onClick={() => void removeMode(mode)}
                aria-label={`Remove ${mode.name} mode`}
                className="inline-flex items-center gap-2 rounded-lg border border-red-900/60 px-3 py-2 text-sm text-red-300 hover:bg-red-950/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Remove
              </button>
            </li>
          ))}
        </ul>
        <form
          onSubmit={addMode}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <label className="sr-only" htmlFor="new-vehicle-mode">
            New mode name
          </label>
          <input
            id="new-vehicle-mode"
            value={newMode}
            onChange={(event) => setNewMode(event.target.value)}
            maxLength={40}
            placeholder="Add a mode"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={saving || !newMode.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            Add mode
          </button>
        </form>
      </section>
    </div>
  );
}
