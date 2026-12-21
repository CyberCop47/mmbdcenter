"use client";

import { LayoutGrid, List, X } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import VehicleShareButton from "@/components/homepage/vehicle-share-button";
import { usePriceVisibility } from "@/components/universal/price-visibility-provider";
import type { VehicleListing } from "@/lib/vehicle";

const currency = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("en-BD");

const VEHICLE_COLUMNS = [
  { key: "serial", label: "SN" },
  { key: "image", label: "Images" },
  { key: "brand", label: "Brand" },
  { key: "model", label: "Model" },
  { key: "color", label: "Color" },
  { key: "year", label: "Year" },
  { key: "cc", label: "CC" },
  { key: "mode", label: "Mode" },
  { key: "grade", label: "Auction\ngrade" },
  { key: "chassis", label: "Chassis\nnumber" },
  { key: "mileage", label: "Mileage\n(km)" },
  { key: "price", label: "Price\n(BDT)" },
] as const;

type VehicleColumnKey = (typeof VEHICLE_COLUMNS)[number]["key"];
type VehicleColumn = (typeof VEHICLE_COLUMNS)[number];

const VEHICLE_COLUMN_WIDTHS: Record<VehicleColumnKey, string> = {
  serial: "minmax(min-content, calc(3ch + 1.75rem))",
  image: "5rem",
  brand: "minmax(7ch, max-content)",
  model: "minmax(7ch, max-content)",
  color: "minmax(7ch, max-content)",
  year: "minmax(4ch, max-content)",
  cc: "minmax(6ch, max-content)",
  mode: "minmax(10ch, max-content)",
  grade: "minmax(3ch, max-content)",
  chassis: "minmax(7ch, max-content)",
  mileage: "minmax(7ch, max-content)",
  price: "minmax(8ch, max-content)",
};

const VEHICLE_COLUMN_CONTENT_LIMITS: Record<VehicleColumnKey, string> = {
  serial: "calc(3ch + 1.75rem)",
  image: "5rem",
  brand: "7ch",
  model: "7ch",
  color: "7ch",
  year: "4ch",
  cc: "6ch",
  mode: "10ch",
  grade: "3ch",
  chassis: "7ch",
  mileage: "7ch",
  price: "8ch",
};

function ExpandableText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const containerRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const hoverTimer = useRef<number | null>(null);
  const tooltipId = useId();
  const tooltipVisible =
    !dismissed && (open || hovered || focused) && position !== null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const bounds = trigger.getBoundingClientRect();
    const popupWidth =
      tooltipRef.current?.getBoundingClientRect().width ||
      Math.min(288, window.innerWidth * 0.75);
    const centeredLeft = bounds.left + (bounds.width - popupWidth) / 2;

    setPosition({
      left: Math.max(
        8,
        Math.min(centeredLeft, window.innerWidth - popupWidth - 8),
      ),
      top: bounds.bottom + 8,
    });
  }, []);

  useEffect(() => {
    if (!tooltipVisible) return;

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [tooltipVisible, updatePosition]);

  useLayoutEffect(() => {
    if (tooltipVisible) updatePosition();
  }, [tooltipVisible, updatePosition]);

  useEffect(
    () => () => {
      if (hoverTimer.current !== null) {
        window.clearTimeout(hoverTimer.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: globalThis.PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target) &&
        !tooltipRef.current?.contains(event.target)
      ) {
        setOpen(false);
        setHovered(false);
        setFocused(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setDismissed(true);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function showTooltip() {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    setDismissed(false);
    updatePosition();
  }

  function delayHoverClose() {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
    }
    hoverTimer.current = window.setTimeout(() => {
      setHovered(false);
      hoverTimer.current = null;
    }, 100);
  }

  return (
    <>
      <span
        ref={containerRef}
        className="relative z-0 block min-w-0 hover:z-20 focus-within:z-20"
      >
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={open}
          aria-controls={tooltipId}
          onMouseEnter={() => {
            setHovered(true);
            showTooltip();
          }}
          onMouseLeave={delayHoverClose}
          onFocus={() => {
            setFocused(true);
            showTooltip();
          }}
          onBlur={() => setFocused(false)}
          onClick={() => {
            setOpen((current) => !current);
            setDismissed(false);
            updatePosition();
          }}
          className="block w-full min-w-0 truncate text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {text}
        </button>
      </span>
      {tooltipVisible &&
        position &&
        createPortal(
          <span
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            onMouseEnter={() => {
              setHovered(true);
              showTooltip();
            }}
            onMouseLeave={delayHoverClose}
            className="fixed z-[100] w-max max-w-[min(18rem,75vw)] whitespace-normal break-words rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-center text-xs font-normal normal-case tracking-normal text-zinc-100 shadow-xl"
            style={{
              left: position.left,
              top: position.top,
            }}
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  );
}

function VehicleImage({
  vehicle,
  className,
}: {
  vehicle: VehicleListing;
  className: string;
}) {
  return vehicle.images[0] ? (
    <Image
      src={vehicle.images[0]}
      alt={`${vehicle.brand} ${vehicle.model}`}
      className={className}
      width={640}
      height={400}
      unoptimized
      sizes="(min-width: 1280px) 30vw, (min-width: 640px) 50vw, 100vw"
    />
  ) : (
    <div
      role="img"
      aria-label="No vehicle image"
      className={`${className} flex items-center justify-center bg-zinc-800 text-xs text-zinc-500`}
    >
      No image
    </div>
  );
}

function getSerialLabel(vehicle: VehicleListing) {
  return vehicle.isSold
    ? "SOLD"
    : vehicle.isRemoved
      ? "REMOVED"
      : String(vehicle.serialNumber ?? "—");
}

function getArchiveLabel(vehicle: VehicleListing) {
  return vehicle.isSold ? "SOLD" : vehicle.isRemoved ? "REMOVED" : null;
}

function VehicleImagePreview({ vehicle }: { vehicle: VehicleListing }) {
  const [open, setOpen] = useState(false);
  const [hoverPosition, setHoverPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const hoverButtonRef = useRef<HTMLButtonElement>(null);

  const updateHoverPosition = useCallback((button: HTMLButtonElement) => {
    const bounds = button.getBoundingClientRect();
    const previewSize = 120;
    setHoverPosition({
      left: Math.max(
        8,
        Math.min(
          bounds.left + bounds.width / 2 - previewSize / 2,
          window.innerWidth - previewSize - 8,
        ),
      ),
      top: Math.max(
        8,
        Math.min(
          bounds.top + bounds.height / 2 - previewSize / 2,
          window.innerHeight - previewSize - 8,
        ),
      ),
    });
  }, []);

  useEffect(() => {
    if (!hoverPosition) return;

    function updateOnLayoutChange() {
      if (hoverButtonRef.current) {
        updateHoverPosition(hoverButtonRef.current);
      }
    }

    window.addEventListener("resize", updateOnLayoutChange);
    window.addEventListener("scroll", updateOnLayoutChange, true);
    return () => {
      window.removeEventListener("resize", updateOnLayoutChange);
      window.removeEventListener("scroll", updateOnLayoutChange, true);
    };
  }, [hoverPosition, updateHoverPosition]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (!vehicle.images[0]) {
    return (
      <VehicleImage
        vehicle={vehicle}
        className="relative z-0 size-full rounded-lg object-cover"
      />
    );
  }

  return (
    <>
      <button
        ref={hoverButtonRef}
        type="button"
        aria-label={`View image of ${vehicle.brand} ${vehicle.model}`}
        onClick={() => setOpen(true)}
        onMouseEnter={(event) => updateHoverPosition(event.currentTarget)}
        onMouseLeave={() => setHoverPosition(null)}
        onFocus={(event) => updateHoverPosition(event.currentTarget)}
        onBlur={() => setHoverPosition(null)}
        className="block size-full cursor-zoom-in rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <VehicleImage
          vehicle={vehicle}
          className="relative z-0 size-full rounded-lg object-cover"
        />
      </button>
      {hoverPosition &&
        createPortal(
          <Image
            src={vehicle.images[0]}
            alt=""
            aria-hidden="true"
            className="vehicle-image-preview-enter pointer-events-none fixed z-[60] size-[120px] rounded-lg border border-zinc-500/80 object-cover shadow-2xl"
            width={640}
            height={400}
            unoptimized
            style={{
              left: hoverPosition.left,
              top: hoverPosition.top,
            }}
          />,
          document.body,
        )}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close image preview"
            onClick={() => setOpen(false)}
            className="absolute inset-0 size-full cursor-zoom-out"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${vehicle.brand} ${vehicle.model} image`}
            className="relative z-10 flex max-h-[90vh] max-w-[90vw] items-center justify-center"
          >
            <Image
              src={vehicle.images[0]}
              alt={`${vehicle.brand} ${vehicle.model}`}
              width={1600}
              height={1200}
              unoptimized
              className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
            />
            <button
              type="button"
              aria-label="Close image preview"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 rounded-full border border-black/20 bg-white p-2 text-black shadow-lg hover:bg-zinc-200"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </section>
        </div>
      )}
    </>
  );
}

function VehicleCard({
  vehicle,
  onSelect,
  rowActions,
}: {
  vehicle: VehicleListing;
  onSelect: () => void;
  rowActions?: ReactNode;
}) {
  const { pricesVisible } = usePriceVisibility();

  return (
    <article className="group min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60 transition hover:border-accent/50">
      <div className="relative aspect-[16/10] overflow-hidden bg-white">
        <button
          type="button"
          onClick={onSelect}
          aria-label={`View ${vehicle.brand} ${vehicle.model}`}
          className="block size-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <VehicleImage vehicle={vehicle} className="size-full object-cover" />
          <span className="absolute left-3 top-3 flex flex-col rounded-lg bg-black/70 px-2 py-1 text-xs text-white">
            <span>SN {vehicle.serialNumber ?? "—"}</span>
            {getArchiveLabel(vehicle) && (
              <span className="font-semibold">{getArchiveLabel(vehicle)}</span>
            )}
            {vehicle.isPublic === false && !getArchiveLabel(vehicle) && (
              <span className="font-semibold">PRIVATE</span>
            )}
          </span>
        </button>
        <VehicleShareButton
          uid={vehicle.uid}
          className="absolute right-3 top-3"
        />
      </div>
      <button
        type="button"
        onClick={onSelect}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-zinc-100">
                {vehicle.brand} {vehicle.model}
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                {vehicle.year} · {vehicle.color}
              </p>
            </div>
            <span className="shrink-0 rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-300">
              Grade {vehicle.auctionGrade}
            </span>
          </div>
          <p className="text-lg font-semibold text-accent">
            {pricesVisible ? currency.format(vehicle.price) : "••••••"}
          </p>
          <p
            className="truncate text-center text-xs text-zinc-400"
            title={vehicle.chassisNumber}
          >
            Chassis: {vehicle.chassisNumber}
          </p>
          <div className="flex items-stretch justify-center gap-2 text-center text-[10px] text-zinc-400 sm:text-xs xl:text-sm">
            <span className="min-w-0 flex-1 truncate rounded-md bg-zinc-800 px-1.5 py-1 sm:px-2">
              {number.format(vehicle.engineCc)} cc
            </span>
            <span className="min-w-0 flex-1 truncate rounded-md bg-zinc-800 px-1.5 py-1 sm:px-2">
              {number.format(vehicle.mileage)} km
            </span>
            <span
              className={`min-w-0 flex-1 truncate rounded-md px-1.5 py-1 sm:px-2 ${
                vehicle.mode ? "bg-zinc-800" : "bg-red-950 text-red-300"
              }`}
            >
              {vehicle.mode?.name ?? "UNSPECIFIED"}
            </span>
          </div>
        </div>
      </button>
      {rowActions && (
        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-2 py-2">
          {rowActions}
        </div>
      )}
    </article>
  );
}

function VehicleRow({
  vehicle,
  onSelect,
  columns,
  rowActions,
  hasRowActions,
}: {
  vehicle: VehicleListing;
  onSelect: () => void;
  columns: readonly VehicleColumn[];
  rowActions?: ReactNode;
  hasRowActions: boolean;
}) {
  const { pricesVisible } = usePriceVisibility();
  const values: Record<VehicleColumnKey, string> = {
    serial: String(vehicle.serialNumber ?? "—"),
    image: "",
    brand: vehicle.brand,
    model: vehicle.model,
    color: vehicle.color,
    year: String(vehicle.year),
    cc: number.format(vehicle.engineCc),
    mode: vehicle.mode?.name ?? "UNSPECIFIED",
    grade: vehicle.auctionGrade,
    chassis: vehicle.chassisNumber,
    mileage: number.format(vehicle.mileage),
    price: number.format(vehicle.price),
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: The row contains independent interactive cells that cannot be nested in a native button.
    <div
      role="button"
      tabIndex={0}
      aria-label={`${vehicle.brand} ${vehicle.model}, SN ${getSerialLabel(vehicle)}`}
      onClick={(event) => {
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest(
            "button, a, input, [role='tooltip'], [role='dialog'], [data-stop-row-navigation]",
          )
        ) {
          return;
        }
        onSelect();
      }}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onSelect();
        }
      }}
      className="col-span-full grid min-w-0 cursor-pointer grid-cols-subgrid items-center gap-y-2 border-b border-zinc-800/80 px-3 py-3 text-sm text-zinc-300 transition hover:bg-zinc-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:px-4"
    >
      {columns.map(({ key }) => (
        <div
          key={key}
          style={{ maxWidth: VEHICLE_COLUMN_CONTENT_LIMITS[key] }}
          className={`min-w-0 justify-self-center overflow-hidden ${
            key === "serial" || key === "price"
              ? "font-semibold text-zinc-100"
              : ""
          }`}
        >
          {key === "image" ? (
            <div className="group/photo relative mx-auto aspect-square w-full max-w-12">
              <VehicleImagePreview vehicle={vehicle} />
            </div>
          ) : key === "serial" ? (
            <div className="flex min-w-0 items-center justify-center gap-0">
              <button
                type="button"
                onClick={onSelect}
                aria-label={`View details for ${vehicle.brand} ${vehicle.model}, SN ${getSerialLabel(vehicle)}`}
                className="min-w-0 max-w-[3ch] flex-1 cursor-pointer truncate text-center font-semibold text-zinc-100 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="block truncate">{values[key]}</span>
                {getArchiveLabel(vehicle) && (
                  <span className="block truncate text-[10px] font-medium text-red-500">
                    {getArchiveLabel(vehicle)}
                  </span>
                )}
                {vehicle.isPublic === false && !getArchiveLabel(vehicle) && (
                  <span className="block truncate text-[10px] font-medium text-amber-500">
                    PRIVATE
                  </span>
                )}
              </button>
            </div>
          ) : key === "mode" && !vehicle.mode ? (
            <span className="block truncate text-center font-semibold text-red-400">
              UNSPECIFIED
            </span>
          ) : key === "price" ? (
            pricesVisible ? (
              <ExpandableText text={values[key]} />
            ) : (
              <span className="block truncate text-center">••••••</span>
            )
          ) : (
            <ExpandableText text={values[key]} />
          )}
        </div>
      ))}
      {hasRowActions && (
        <div className="flex min-w-0 items-center justify-center gap-0 [&_button]:size-6 [&_button]:p-0 [&_div]:gap-0 [&_svg]:size-3">
          {rowActions}
        </div>
      )}
    </div>
  );
}

function EmptyVehicleMessage({
  message,
  description,
}: {
  message: string;
  description: string;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-medium text-zinc-300">{message}</p>
      <p className="mt-2 text-sm text-zinc-500">{description}</p>
    </div>
  );
}

export function VehicleDetailDialog({
  vehicle,
  onClose,
  notice,
}: {
  vehicle: VehicleListing | null;
  onClose: () => void;
  notice?: string;
}) {
  const [activeImage, setActiveImage] = useState(0);
  const [activeAuctionSheet, setActiveAuctionSheet] = useState(0);
  const { pricesVisible } = usePriceVisibility();

  if (!vehicle) return null;

  const details = [
    ["Brand", vehicle.brand],
    ["Model", vehicle.model],
    ["Color", vehicle.color],
    ["Mode", vehicle.mode?.name ?? "UNSPECIFIED"],
    ["Year", String(vehicle.year)],
    ["Engine", `${number.format(vehicle.engineCc)} cc`],
    ["Auction grade", vehicle.auctionGrade],
    ["Chassis number", vehicle.chassisNumber],
    [
      pricesVisible ? "Price (BDT)" : "Price hidden",
      pricesVisible ? currency.format(vehicle.price) : "••••••",
    ],
    ["Mileage", `${number.format(vehicle.mileage)} km`],
  ];
  if (vehicle.description) {
    details.push(["Description", vehicle.description]);
  }
  const galleryImages = vehicle.images.map((src) => ({
    src,
    label: "Vehicle image",
  }));
  const activeImageIndex = Math.min(activeImage, galleryImages.length - 1);
  const activeImageEntry = galleryImages[activeImageIndex];
  const auctionSheetImages = vehicle.auctionSheets;
  const activeSheetIndex = Math.min(
    activeAuctionSheet,
    auctionSheetImages.length - 1,
  );
  const activeSheet = auctionSheetImages[activeSheetIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Close vehicle details"
        onClick={onClose}
        className="absolute inset-0 size-full cursor-default"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vehicle-detail-title"
        className="relative z-10 max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-4 shadow-2xl sm:p-6"
      >
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-accent">
              Vehicle SN {getSerialLabel(vehicle)}
            </p>
            <h2
              id="vehicle-detail-title"
              className="mt-1 text-xl font-semibold text-zinc-100"
            >
              {vehicle.brand} {vehicle.model}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle details"
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        {notice && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-amber-700/50 bg-amber-950/40 p-3 text-sm text-amber-200"
          >
            {notice}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]">
          <div className="space-y-3">
            <div className="aspect-[16/10] overflow-hidden rounded-xl bg-white">
              {activeImageEntry ? (
                <Image
                  src={activeImageEntry.src}
                  alt={`${vehicle.brand} ${vehicle.model}, ${activeImageEntry.label.toLowerCase()} ${activeImageIndex + 1}`}
                  className="size-full object-cover"
                  width={960}
                  height={600}
                  unoptimized
                  sizes="(min-width: 640px) 60vw, 100vw"
                />
              ) : (
                <div
                  role="img"
                  aria-label="No vehicle image"
                  className="flex size-full items-center justify-center text-sm text-zinc-500"
                >
                  No image available
                </div>
              )}
            </div>
            {galleryImages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {galleryImages.map((image, index) => (
                  <button
                    key={`${image.src}-${index}`}
                    type="button"
                    aria-label={`Show ${image.label.toLowerCase()} ${index + 1}`}
                    aria-pressed={activeImageIndex === index}
                    onClick={() => setActiveImage(index)}
                    className={`size-16 shrink-0 overflow-hidden rounded-lg border ${
                      activeImageIndex === index
                        ? "border-accent"
                        : "border-zinc-700"
                    }`}
                  >
                    <Image
                      src={image.src}
                      alt=""
                      className="size-full object-cover"
                      width={64}
                      height={64}
                      unoptimized
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
          <dl className="grid content-start grid-cols-2 gap-3">
            {details.map(([label, value]) => (
              <div
                key={label}
                className="min-w-0 rounded-lg border border-zinc-800 bg-white/70 p-3"
              >
                <dt className="text-xs text-zinc-500">{label}</dt>
                <dd
                  className={`mt-1 break-words text-sm font-medium ${
                    label === "Mode" && !vehicle.mode
                      ? "text-red-400"
                      : "text-zinc-200"
                  }`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {auctionSheetImages.length > 0 && (
          <section className="mt-6 border-t border-zinc-800 pt-5">
            <h3 className="font-semibold text-zinc-100">Auction sheet</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <div className="relative min-h-48 overflow-hidden rounded-xl bg-white">
                <Image
                  src={activeSheet}
                  alt={`Auction sheet page ${activeSheetIndex + 1}`}
                  className="max-h-[55vh] w-full object-contain"
                  width={960}
                  height={1200}
                  unoptimized
                  sizes="(min-width: 640px) 60vw, 100vw"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto sm:flex-col">
                {auctionSheetImages.map((sheet, index) => (
                  <button
                    key={sheet}
                    type="button"
                    aria-label={`Show auction sheet page ${index + 1}`}
                    aria-pressed={activeSheetIndex === index}
                    onClick={() => setActiveAuctionSheet(index)}
                    className={`relative size-20 shrink-0 overflow-hidden rounded-lg border ${
                      activeSheetIndex === index
                        ? "border-accent"
                        : "border-zinc-700"
                    }`}
                  >
                    <Image
                      src={sheet}
                      alt=""
                      className="size-full object-cover"
                      width={80}
                      height={80}
                      unoptimized
                    />
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </section>
    </div>
  );
}

export default function VehicleList({
  vehicles,
  onSelect,
  emptyMessage = "No vehicles available",
  emptyDescription = "Adjust the filters or add a vehicle",
  toolbarStart,
  view: controlledView,
  onViewChange,
  showToolbarControls = true,
  showAuctionDetails = true,
  rowActions,
}: {
  vehicles: VehicleListing[];
  onSelect: (vehicle: VehicleListing) => void;
  emptyMessage?: string;
  emptyDescription?: string;
  toolbarStart?: ReactNode;
  view?: "cards" | "list";
  onViewChange?: (view: "cards" | "list") => void;
  showToolbarControls?: boolean;
  showAuctionDetails?: boolean;
  rowActions?: (vehicle: VehicleListing) => ReactNode;
}) {
  const { pricesVisible } = usePriceVisibility();
  const [viewOverride, setViewOverride] = useState<"cards" | "list" | null>(
    null,
  );
  const [responsiveView, setResponsiveView] = useState<"cards" | "list">(
    "cards",
  );
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 1023px)");
    const updateResponsiveView = () => {
      setIsMobile(mobileQuery.matches);
      setResponsiveView(mobileQuery.matches ? "cards" : "list");
    };
    updateResponsiveView();
    mobileQuery.addEventListener("change", updateResponsiveView);
    return () =>
      mobileQuery.removeEventListener("change", updateResponsiveView);
  }, []);

  const currentView = isMobile
    ? "cards"
    : (controlledView ?? viewOverride ?? responsiveView);
  const hasToolbar = showToolbarControls || toolbarStart != null;
  const visibleColumns = showAuctionDetails
    ? VEHICLE_COLUMNS
    : VEHICLE_COLUMNS.filter(({ key }) => key !== "grade" && key !== "chassis");
  const listGridStyle = {
    gridTemplateColumns: `${visibleColumns
      .map(({ key }) => VEHICLE_COLUMN_WIDTHS[key])
      .join(" ")}${rowActions ? " max-content" : ""}`,
    width: "max-content",
    minWidth: "100%",
    columnGap: 0,
    justifyContent: "space-between",
  };

  function changeView(nextView: "cards" | "list") {
    if (onViewChange) {
      onViewChange(nextView);
    } else {
      setViewOverride(nextView);
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {hasToolbar && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3 sm:px-5">
          {toolbarStart}
          {showToolbarControls && (
            <p className="shrink-0 text-sm text-zinc-400">
              {vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}
            </p>
          )}
        </div>
      )}

      <fieldset className="pointer-events-none absolute bottom-4 right-4 z-20 hidden items-center rounded-xl border border-zinc-700 bg-zinc-950/95 p-1 shadow-xl backdrop-blur lg:flex">
        <legend className="sr-only">Vehicle view</legend>
        <button
          type="button"
          aria-label="Grid view"
          aria-pressed={currentView === "cards"}
          onClick={() => changeView("cards")}
          className={`pointer-events-auto flex size-9 items-center justify-center rounded-lg transition ${
            currentView === "cards"
              ? "bg-accent text-zinc-950"
              : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          }`}
        >
          <LayoutGrid aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="List view"
          aria-pressed={currentView === "list"}
          onClick={() => changeView("list")}
          className={`pointer-events-auto flex size-9 items-center justify-center rounded-lg transition ${
            currentView === "list"
              ? "bg-accent text-zinc-950"
              : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          }`}
        >
          <List aria-hidden="true" className="size-4" />
        </button>
      </fieldset>

      {currentView === "cards" ? (
        vehicles.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <p className="font-medium text-zinc-300">{emptyMessage}</p>
            <p className="mt-2 text-sm text-zinc-500">{emptyDescription}</p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-20 sm:p-5 sm:pb-20">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {vehicles.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  onSelect={() => onSelect(vehicle)}
                  rowActions={rowActions?.(vehicle)}
                />
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="vehicle-horizontal-scroll relative min-h-0 flex-1 overflow-auto p-4 pb-20">
          <div className="grid gap-2" style={listGridStyle}>
            <div className="sticky top-0 z-10 col-span-full grid grid-cols-subgrid items-center gap-y-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wide text-zinc-400 sm:px-4">
              {visibleColumns.map(({ key, label }) => (
                <div
                  key={key}
                  className="min-w-0 overflow-hidden text-ellipsis whitespace-pre-line leading-tight"
                >
                  {key === "price" && !pricesVisible ? "....." : label}
                </div>
              ))}
              {rowActions && <div className="min-w-0">Actions</div>}
            </div>
            {vehicles.length > 0 ? (
              vehicles.map((vehicle) => (
                <VehicleRow
                  key={vehicle.id}
                  vehicle={vehicle}
                  onSelect={() => onSelect(vehicle)}
                  columns={visibleColumns}
                  rowActions={rowActions?.(vehicle)}
                  hasRowActions={rowActions != null}
                />
              ))
            ) : (
              <div className="col-span-full">
                <EmptyVehicleMessage
                  message={emptyMessage}
                  description={emptyDescription}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
