"use client";

import { Check, ChevronDown, Search, SlidersHorizontal } from "lucide-react";

import { useEffect, useRef, useState } from "react";

type SortField = "price" | "mileage";
type SortDirection = "asc" | "desc";
type RangeValues = {
  from: string;
  to: string;
};
type RangeHandle = "from" | "to";

const PRICE_STEP = 100_000;
const PRICE_MAX = 50_000_000;
const MILEAGE_STEP = 1_000;
const MILEAGE_MAX = 1_000_000;

function FilterSection({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-zinc-800 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition hover:text-white"
      >
        <span className="font-medium text-zinc-200">{title}</span>
        <span className="flex items-center gap-2">
          <span className="text-sm text-zinc-500">{summary}</span>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 text-zinc-500 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>
      <div
        aria-hidden={!open}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ${
          open
            ? "grid-rows-[1fr] pb-4 opacity-100"
            : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className={open ? "overflow-visible" : "overflow-hidden"}>
          {children}
        </div>
      </div>
    </section>
  );
}

function DualRangeSlider({
  label,
  unit,
  from,
  to,
  max,
  step,
  onChange,
}: {
  label: string;
  unit: string;
  from: number;
  to: number;
  max: number;
  step: number;
  onChange: (range: { from: number; to: number }) => void;
}) {
  const [activeHandle, setActiveHandle] = useState<RangeHandle | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<RangeHandle | null>(
    null,
  );
  const trackRef = useRef<HTMLFieldSetElement>(null);
  const fromPercent = (from / max) * 100;
  const toPercent = (to / max) * 100;

  function updateFromPointer(handle: RangeHandle, clientX: number) {
    const track = trackRef.current;
    if (!track) return;

    const bounds = track.getBoundingClientRect();
    if (!bounds.width) return;
    const ratio = Math.min(
      1,
      Math.max(0, (clientX - bounds.left) / bounds.width),
    );
    const value = Math.min(max, Math.round((ratio * max) / step) * step);

    onChange(
      handle === "from"
        ? { from: Math.min(value, to), to }
        : { from, to: Math.max(value, from) },
    );
  }

  function handlePointerDown(event: React.PointerEvent<HTMLFieldSetElement>) {
    if (event.button !== 0) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;

    const target =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>("[data-range-handle]")
        : null;
    const targetHandle = target?.dataset.rangeHandle;
    const valueAtPointer = Math.min(
      max,
      Math.max(0, ((event.clientX - bounds.left) / bounds.width) * max),
    );
    const handle =
      targetHandle === "from" || targetHandle === "to"
        ? targetHandle
        : Math.abs(valueAtPointer - from) < Math.abs(valueAtPointer - to)
          ? "from"
          : "to";

    setActiveHandle(handle);
    setDraggingHandle(handle);
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(handle, event.clientX);
  }

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
    handle: RangeHandle,
  ) {
    const currentValue = handle === "from" ? from : to;
    const minValue = handle === "from" ? 0 : from;
    const maxValue = handle === "from" ? to : max;
    let nextValue: number;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        nextValue = currentValue + step;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        nextValue = currentValue - step;
        break;
      case "PageUp":
        nextValue = currentValue + step * 10;
        break;
      case "PageDown":
        nextValue = currentValue - step * 10;
        break;
      case "Home":
        nextValue = minValue;
        break;
      case "End":
        nextValue = maxValue;
        break;
      default:
        return;
    }

    event.preventDefault();
    nextValue = Math.min(maxValue, Math.max(minValue, nextValue));
    onChange(
      handle === "from" ? { from: nextValue, to } : { from, to: nextValue },
    );
  }

  function handleFor(value: number, handle: RangeHandle) {
    const lowerLimit = handle === "from" ? 0 : from;
    const upperLimit = handle === "from" ? to : max;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${label} ${handle === "from" ? "minimum" : "maximum"}`}
        aria-orientation="horizontal"
        aria-valuemin={lowerLimit}
        aria-valuemax={upperLimit}
        aria-valuenow={value}
        aria-valuetext={`${new Intl.NumberFormat("en-BD").format(value)} ${unit}`}
        data-range-handle={handle}
        onKeyDown={(event) => handleKeyDown(event, handle)}
        onFocus={() => setActiveHandle(handle)}
        className={`absolute top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-[3px] border-accent bg-zinc-950 shadow-[0_0_0_3px_rgb(136_211_255_/_12%)] outline-none transition-[transform,box-shadow] hover:scale-110 focus-visible:scale-110 focus-visible:shadow-[0_0_0_3px_#09090b,0_0_0_5px_#88d3ff] active:cursor-grabbing ${
          activeHandle === handle ? "z-10" : "z-0"
        }`}
        style={{ left: `${(value / max) * 100}%` }}
      />
    );
  }

  return (
    <fieldset
      ref={trackRef}
      aria-label={`${label} range`}
      onPointerDown={handlePointerDown}
      onPointerMove={(event) => {
        if (draggingHandle) updateFromPointer(draggingHandle, event.clientX);
      }}
      onPointerUp={() => setDraggingHandle(null)}
      onPointerCancel={() => setDraggingHandle(null)}
      onLostPointerCapture={() => setDraggingHandle(null)}
      className="relative mx-[9px] m-0 h-6 min-w-0 touch-none select-none border-0 p-0"
    >
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-zinc-700" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
        style={{
          left: `${fromPercent}%`,
          width: `${Math.max(0, toPercent - fromPercent)}%`,
        }}
      />
      {handleFor(from, "from")}
      {handleFor(to, "to")}
    </fieldset>
  );
}

function RangeControls({
  label,
  unit,
  step,
  max,
  values,
  onChange,
  sortDirection,
  onSortChange,
}: {
  label: string;
  unit: string;
  step: number;
  max: number;
  values: RangeValues;
  onChange: (values: RangeValues) => void;
  sortDirection: SortDirection | null;
  onSortChange: (direction: SortDirection) => void;
}) {
  const parsedFrom = values.from === "" ? 0 : Number(values.from);
  const parsedTo = values.to === "" ? max : Number(values.to);
  const rangeIsValid =
    Number.isFinite(parsedFrom) &&
    Number.isFinite(parsedTo) &&
    parsedFrom >= 0 &&
    parsedFrom <= parsedTo &&
    parsedTo <= max;
  const fromValue = rangeIsValid ? parsedFrom : 0;
  const toValue = rangeIsValid ? parsedTo : max;

  const fieldClassName =
    "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15";

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg bg-zinc-950/70 px-3 py-3">
        <DualRangeSlider
          label={label}
          unit={unit}
          from={fromValue}
          to={toValue}
          max={max}
          step={step}
          onChange={(range) =>
            onChange({
              from: range.from === 0 ? "" : String(range.from),
              to: range.to === max ? "" : String(range.to),
            })
          }
        />

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 text-xs text-zinc-500">
            <span>From ({unit})</span>
            <input
              type="number"
              min={0}
              max={max}
              step={step}
              value={values.from}
              onChange={(event) =>
                onChange({ ...values, from: event.target.value })
              }
              placeholder="Any"
              className={fieldClassName}
            />
          </label>
          <label className="space-y-1.5 text-xs text-zinc-500">
            <span>To ({unit})</span>
            <input
              type="number"
              min={0}
              max={max}
              step={step}
              value={values.to}
              onChange={(event) =>
                onChange({ ...values, to: event.target.value })
              }
              placeholder="Any"
              className={fieldClassName}
            />
          </label>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Sort by {label.toLowerCase()}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["desc", "Highest to lowest"],
              ["asc", "Lowest to highest"],
            ] as const
          ).map(([direction, text]) => (
            <button
              key={direction}
              type="button"
              aria-pressed={sortDirection === direction}
              onClick={() => onSortChange(direction)}
              className={`rounded-lg border px-2 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                sortDirection === direction
                  ? "border-accent/50 bg-accent/10 text-accent"
                  : "border-zinc-800 bg-zinc-950/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function HybridDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const options = [
    { value: "any", label: "Any" },
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
  ];
  const selectedLabel =
    options.find((option) => option.value === value)?.label ?? "Any";

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        aria-label={`Hybrid system: ${selectedLabel}`}
        aria-expanded={open}
        aria-controls="hybrid-filter-options"
        aria-haspopup="true"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="flex w-full items-center justify-between rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
      >
        {selectedLabel}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 text-zinc-500 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <div
        id="hybrid-filter-options"
        aria-hidden={!open}
        inert={!open}
        className={`absolute bottom-full left-0 right-0 z-20 mb-2 origin-bottom rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-xl shadow-black/30 transition-all duration-200 ${
          open
            ? "visible translate-y-0 scale-100 opacity-100"
            : "invisible translate-y-2 scale-95 opacity-0"
        }`}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => {
              onChange(option.value);
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {option.label}
            {value === option.value && (
              <Check aria-hidden="true" className="size-4 text-accent" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function VehicleSearchPanel() {
  const [query, setQuery] = useState("");
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [price, setPrice] = useState<RangeValues>({ from: "", to: "" });
  const [mileage, setMileage] = useState<RangeValues>({
    from: "",
    to: "",
  });
  const [hybrid, setHybrid] = useState("any");
  const [sort, setSort] = useState<{
    field: SortField;
    direction: SortDirection;
  } | null>(null);
  const [applied, setApplied] = useState(false);

  function setRange(
    update: (values: RangeValues) => void,
    values: RangeValues,
  ) {
    update(values);
    setApplied(false);
  }

  function setSortBy(field: SortField, direction: SortDirection) {
    setSort({ field, direction });
    setApplied(false);
  }

  function formatRange(range: RangeValues, prefix: string, suffix = "") {
    if (!range.from && !range.to) return "Any";
    const format = (value: string) =>
      value
        ? `${prefix}${new Intl.NumberFormat("en-BD").format(Number(value))}${suffix}`
        : "Any";
    return `${format(range.from)} – ${format(range.to)}`;
  }
  const priceSummary = formatRange(price, "৳");
  const mileageSummary = formatRange(mileage, "", " km");
  const hybridSummary =
    hybrid === "any" ? "Any" : hybrid === "yes" ? "Yes" : "No";

  return (
    <section className="flex h-[min(75vh,48rem)] min-h-[min(32rem,75vh)] w-full flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/80 shadow-lg shadow-black/10">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setApplied(true);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="shrink-0 border-b border-zinc-800 p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent ring-1 ring-accent/15">
              <Search aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                Find a vehicle
              </h1>
              <p className="mt-1 text-sm text-zinc-500">
                Search and refine the inventory
              </p>
            </div>
          </div>

          <label className="relative block">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setApplied(false);
              }}
              placeholder="Make, model, or keyword"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-3 pl-10 pr-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 sm:px-6">
          <div className="flex items-center gap-2 py-4">
            <SlidersHorizontal
              aria-hidden="true"
              className="size-4 text-accent"
            />
            <h2 className="text-sm font-semibold tracking-wide text-zinc-200">
              Advanced options
            </h2>
            <span className="ml-auto text-xs text-zinc-600">
              Refine your search
            </span>
          </div>

          <FilterSection
            title="Price"
            summary={priceSummary}
            open={openFilter === "price"}
            onToggle={() =>
              setOpenFilter((current) => (current === "price" ? null : "price"))
            }
          >
            <RangeControls
              label="Price"
              unit="৳"
              step={PRICE_STEP}
              max={PRICE_MAX}
              values={price}
              onChange={(values) => setRange(setPrice, values)}
              sortDirection={sort?.field === "price" ? sort.direction : null}
              onSortChange={(direction) => setSortBy("price", direction)}
            />
          </FilterSection>

          <FilterSection
            title="Mileage"
            summary={mileageSummary}
            open={openFilter === "mileage"}
            onToggle={() =>
              setOpenFilter((current) =>
                current === "mileage" ? null : "mileage",
              )
            }
          >
            <RangeControls
              label="Mileage"
              unit="km"
              step={MILEAGE_STEP}
              max={MILEAGE_MAX}
              values={mileage}
              onChange={(values) => setRange(setMileage, values)}
              sortDirection={sort?.field === "mileage" ? sort.direction : null}
              onSortChange={(direction) => setSortBy("mileage", direction)}
            />
          </FilterSection>

          <FilterSection
            title="Hybrid"
            summary={hybridSummary}
            open={openFilter === "hybrid"}
            onToggle={() =>
              setOpenFilter((current) =>
                current === "hybrid" ? null : "hybrid",
              )
            }
          >
            <HybridDropdown
              value={hybrid}
              onChange={(value) => {
                setHybrid(value);
                setApplied(false);
              }}
            />
          </FilterSection>
        </div>

        <div className="shrink-0 border-t border-zinc-800 bg-zinc-900 px-5 py-4 sm:px-6">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-zinc-950 shadow-lg shadow-accent/10 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 active:scale-[0.99]"
          >
            {applied ? (
              <>
                <Check aria-hidden="true" className="size-4" />
                Filters applied
              </>
            ) : (
              "Apply filters"
            )}
          </button>
          <p
            aria-live="polite"
            className="mt-2 min-h-4 text-center text-xs text-zinc-500"
          >
            {applied ? "Your search filters are up to date." : ""}
          </p>
        </div>
      </form>
    </section>
  );
}
