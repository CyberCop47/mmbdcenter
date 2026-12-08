import { BarChart3, CarFront, CircleDollarSign } from "lucide-react";

const metrics = [
  {
    title: "Cars currently listed",
    icon: CarFront,
  },
  {
    title: "Cars sold",
    icon: CircleDollarSign,
  },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <p className="text-sm font-medium text-accent">Overview</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          A quick view of your dealership inventory.
        </p>
      </header>

      <section
        aria-label="Vehicle summary"
        className="grid gap-4 sm:grid-cols-2"
      >
        {metrics.map(({ title, icon: Icon }) => (
          <article
            key={title}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-zinc-300">{title}</p>
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <Icon aria-hidden="true" className="size-5" />
              </span>
            </div>
            <p className="mt-6 text-3xl font-semibold text-zinc-100">—</p>
            <p className="mt-2 text-xs text-zinc-500">
              Available when vehicle inventory is connected.
            </p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 sm:p-8">
        <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
          <BarChart3 aria-hidden="true" className="size-5" />
        </div>
        <h2 className="mt-5 text-lg font-semibold">
          Your activity at a glance
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">
          Listing and sales totals will update here once car management is
          connected to the inventory database.
        </p>
      </section>
    </div>
  );
}
