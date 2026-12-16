"use client";

import Fuse from "fuse.js";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import VehicleList from "@/components/homepage/vehicle-list";
import VehicleSearchPanel from "@/components/homepage/vehicle-search-panel";
import type { VehicleFilters, VehicleListing } from "@/lib/vehicle";

const defaultFilters: VehicleFilters = {
  query: "",
  minPrice: null,
  maxPrice: null,
  minMileage: null,
  maxMileage: null,
  hybrid: { hybrid: true, nonHybrid: true, electric: true },
  sort: null,
};

const FIELD_ALIASES = new Map([
  ["brand", "brand"],
  ["make", "brand"],
  ["model", "model"],
  ["color", "color"],
  ["sn", "sn"],
  ["serial", "sn"],
  ["serial number", "sn"],
  ["chassis", "chassis"],
  ["chassis number", "chassis"],
  ["year", "year"],
  ["cc", "cc"],
  ["engine", "cc"],
  ["engine cc", "cc"],
  ["mileage", "mileage"],
  ["km", "mileage"],
  ["price", "price"],
  ["hybrid", "hybrid"],
  ["electric", "electric"],
  ["grade", "grade"],
  ["auction grade", "grade"],
  ["showroom", "showroom"],
]);

const FIELD_PATTERN = [...FIELD_ALIASES.keys()]
  .sort((first, second) => second.length - first.length)
  .map((field) => field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");
const SCOPED_QUERY_PATTERN = new RegExp(
  `\\b(${FIELD_PATTERN})\\s*:\\s*(.*?)(?=\\s+\\b(?:${FIELD_PATTERN})\\s*:|$)`,
  "gi",
);

function parseSearchQuery(query: string) {
  const scopedFilters: { field: string; value: string }[] = [];
  const remainingQuery = query.replace(
    SCOPED_QUERY_PATTERN,
    (_match, field: string, value: string) => {
      const normalizedField = FIELD_ALIASES.get(field.toLowerCase());
      const normalizedValue = value.trim().replace(/^["']|["']$/g, "");
      if (normalizedField && normalizedValue) {
        scopedFilters.push({ field: normalizedField, value: normalizedValue });
      }
      return " ";
    },
  );
  return { scopedFilters, freeQuery: remainingQuery.trim() };
}

function matchesScopedFilter(
  vehicle: VehicleListing,
  field: string,
  value: string,
) {
  const normalizedValue = value.toLocaleLowerCase();
  switch (field) {
    case "sn":
      return (
        String(vehicle.serialNumber ?? "").toLocaleLowerCase() ===
        normalizedValue
      );
    case "brand":
    case "model":
    case "color":
    case "chassis":
    case "showroom":
      return vehicle[field === "chassis" ? "chassisNumber" : field]
        .toLocaleLowerCase()
        .includes(normalizedValue);
    case "year":
      return String(vehicle.year) === value;
    case "cc":
      return String(vehicle.engineCc) === value;
    case "mileage":
      return String(vehicle.mileage) === value;
    case "price":
      return String(vehicle.price) === value;
    case "hybrid":
      return ["hybrid", "yes", "true"].includes(normalizedValue)
        ? vehicle.isHybrid
        : ["non-hybrid", "no", "false"].includes(normalizedValue)
          ? !vehicle.isHybrid
          : (vehicle.isHybrid ? "hybrid" : "non-hybrid").includes(
              normalizedValue,
            );
    case "electric":
      return ["electric", "yes", "true"].includes(normalizedValue)
        ? Boolean(vehicle.isElectric)
        : ["no", "false", "non-electric"].includes(normalizedValue)
          ? !vehicle.isElectric
          : Boolean(vehicle.isElectric);
    case "grade":
      return vehicle.auctionGrade.toLocaleLowerCase().includes(normalizedValue);
    default:
      return false;
  }
}

export default function VehicleInventory({
  vehicles,
}: {
  vehicles: VehicleListing[];
}) {
  const router = useRouter();
  const [filters, setFilters] = useState(defaultFilters);
  const [searchOpen, setSearchOpen] = useState(true);
  const [viewOverride, setViewOverride] = useState<"cards" | "list" | null>(
    null,
  );
  const [responsiveView, setResponsiveView] = useState<"cards" | "list">(
    "cards",
  );
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);
  const [searchPanelWidth, setSearchPanelWidth] = useState<number | null>(null);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const showSearchOnMobile = () => {
      if (!desktopQuery.matches) {
        setSearchPanelWidth(null);
        setSearchOpen(true);
      }
    };
    desktopQuery.addEventListener("change", showSearchOnMobile);
    return () => desktopQuery.removeEventListener("change", showSearchOnMobile);
  }, []);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 1023px)");
    const updateResponsiveView = () => {
      setResponsiveView(mobileQuery.matches ? "cards" : "list");
    };
    updateResponsiveView();
    mobileQuery.addEventListener("change", updateResponsiveView);
    return () =>
      mobileQuery.removeEventListener("change", updateResponsiveView);
  }, []);

  useEffect(() => {
    const savedView = window.localStorage.getItem("caralog-vehicle-view");
    if (savedView === "cards" || savedView === "list") {
      setViewOverride(savedView);
    }
  }, []);

  useEffect(() => {
    if (viewOverride) {
      window.localStorage.setItem("caralog-vehicle-view", viewOverride);
    }
  }, [viewOverride]);

  const searchIndex = useMemo(
    () =>
      new Fuse(vehicles, {
        keys: ["brand", "model", "description"],
        threshold: 0.35,
        ignoreLocation: true,
        useTokenSearch: true,
        tokenMatch: "all",
      }),
    [vehicles],
  );

  const filteredVehicles = useMemo(() => {
    const { freeQuery, scopedFilters } = parseSearchQuery(filters.query);
    const freeSearchMatches = freeQuery
      ? new Set(searchIndex.search(freeQuery).map(({ item }) => item.uid))
      : null;
    const result = vehicles.filter((vehicle) => {
      const matchesQuery =
        (!freeSearchMatches || freeSearchMatches.has(vehicle.uid)) &&
        scopedFilters.every(({ field, value }) =>
          matchesScopedFilter(vehicle, field, value),
        );
      const matchesPrice =
        (filters.minPrice === null || vehicle.price >= filters.minPrice) &&
        (filters.maxPrice === null || vehicle.price <= filters.maxPrice);
      const matchesMileage =
        (filters.minMileage === null ||
          vehicle.mileage >= filters.minMileage) &&
        (filters.maxMileage === null || vehicle.mileage <= filters.maxMileage);
      const matchesHybrid = vehicle.isHybrid
        ? filters.hybrid.hybrid
        : vehicle.isElectric
          ? filters.hybrid.electric
          : filters.hybrid.nonHybrid;

      return matchesQuery && matchesPrice && matchesMileage && matchesHybrid;
    });

    if (filters.sort) {
      const { field, direction } = filters.sort;
      const multiplier = direction === "asc" ? 1 : -1;
      result.sort(
        (first, second) => (first[field] - second[field]) * multiplier,
      );
    }
    return result;
  }, [filters, searchIndex, vehicles]);

  const currentView =
    responsiveView === "cards" ? "cards" : (viewOverride ?? responsiveView);

  function collapseSearch() {
    const panelWidth = searchPanelRef.current?.getBoundingClientRect().width;
    if (panelWidth) setSearchPanelWidth(panelWidth);
    setSearchOpen(false);
  }

  function applyFilters(nextFilters: VehicleFilters) {
    setFilters(nextFilters);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setSearchOpen(true);
      window.requestAnimationFrame(() => {
        resultsSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
      return;
    }
    collapseSearch();
  }

  return (
    <div
      className={`relative flex w-full flex-1 flex-col items-stretch lg:flex-row ${
        searchOpen ? "gap-5" : "gap-0"
      }`}
      style={{ fontFamily: "var(--font-red-rose-face)" }}
    >
      <div
        ref={searchPanelRef}
        aria-hidden={!searchOpen}
        inert={!searchOpen}
        onTransitionEnd={(event) => {
          if (
            event.target === event.currentTarget &&
            event.propertyName === "width" &&
            searchOpen
          ) {
            setSearchPanelWidth(null);
          }
        }}
        className={`relative shrink-0 overflow-visible transition-[width] duration-300 ease-in-out ${
          searchOpen ? "w-full lg:w-[30%]" : "w-full lg:w-0"
        }`}
      >
        <div
          className={`h-full transition-[translate,opacity] duration-300 ease-in-out ${
            searchOpen
              ? "translate-x-0 opacity-100"
              : "-translate-x-full opacity-0"
          }`}
          style={
            searchPanelWidth === null ? undefined : { width: searchPanelWidth }
          }
        >
          <VehicleSearchPanel
            onApplyFilters={applyFilters}
            onCollapse={collapseSearch}
            vehicleCount={filteredVehicles.length}
          />
        </div>
      </div>

      <section
        ref={resultsSectionRef}
        aria-label="Vehicle listings"
        className="scroll-mt-20 flex h-[min(75vh,48rem)] min-h-[28rem] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-white lg:min-h-[min(32rem,75vh)]"
      >
        <VehicleList
          vehicles={filteredVehicles}
          onSelect={(vehicle) => router.push(`/vehicles/${vehicle.uid}`)}
          view={currentView}
          onViewChange={setViewOverride}
          showToolbarControls={false}
          showAuctionDetails={!searchOpen}
        />
      </section>

      {!searchOpen && (
        <button
          type="button"
          aria-label="Show vehicle search filters"
          onClick={() => setSearchOpen(true)}
          className="fixed left-3 top-1/2 z-30 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-black bg-white text-zinc-300 shadow-lg shadow-black/30 transition-colors duration-200 hover:bg-zinc-100 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:flex"
        >
          <Search aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  );
}
