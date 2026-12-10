import { CarFront, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Suspense } from "react";
import LoadingScreen from "@/components/universal/loading-screen";
import { getCurrentUser } from "@/lib/current-user";

export default function ManageCarsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">Inventory</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Manage cars
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Add, update, and manage vehicle listings.
          </p>
        </div>
        <button
          type="button"
          disabled
          title="Vehicle management is not connected yet"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 opacity-60"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add a car
        </button>
      </header>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
            />
            <input
              type="search"
              placeholder="Search by make, model, or stock number"
              disabled
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-zinc-200 placeholder:text-zinc-600"
            />
          </label>
          <Suspense
            fallback={
              <LoadingScreen
                compact
                title="Loading owner filter"
                message="Checking permissions…"
              />
            }
          >
            <AdminOwnerFilter />
          </Suspense>
        </div>
        <div className="mt-5 flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 px-5 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <CarFront aria-hidden="true" className="size-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-zinc-200">
            Vehicle inventory is not connected yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-zinc-500">
            This section is ready for listings, editing, removal, and owner
            filtering. Those actions will be enabled once the vehicle data model
            and its fields are defined.
          </p>
        </div>
      </section>
    </div>
  );
}

async function AdminOwnerFilter() {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") return null;

  return (
    <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-500">
      <SlidersHorizontal aria-hidden="true" className="size-4 text-accent/70" />
      <span className="sr-only">Filter cars by owner</span>
      <select
        disabled
        className="min-h-10 cursor-not-allowed bg-transparent pr-2 outline-none"
      >
        <option className="bg-zinc-900">All owners</option>
        <option className="bg-zinc-900">My cars</option>
      </select>
    </label>
  );
}
