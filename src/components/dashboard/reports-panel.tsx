"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Report = {
  id: number;
  title: string;
  description: string;
  proofFiles: string[];
  status: "PENDING" | "DISMISSED" | "UPHELD" | "WITHDRAWN";
  createdAt: string;
  resolvedAt: string | null;
  reporter: {
    name: string | null;
    phone: string;
    dealership: string;
  };
  resolvedBy: { name: string | null; phone: string } | null;
  vehicle: {
    uid: string;
    brand: string;
    model: string;
    chassisNumber: string;
    owner: {
      name: string | null;
      phone: string;
      dealership: string;
    } | null;
  };
};

export default function ReportsPanel() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState<number | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/reports", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null) {
        setError("Could not load vehicle reports.");
        return;
      }
      const data = result as { reports?: Report[] };
      setReports(data.reports ?? []);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function resolve(report: Report, status: "DISMISSED" | "UPHELD") {
    setWorkingId(report.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const detail =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not resolve report.";
        setError(detail);
        return;
      }
      await loadReports();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-accent">Administration</p>
          <h1 className="mt-2 text-3xl font-semibold">Vehicle reports</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Pending reports hide the listing until reviewed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
          className="rounded-xl border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:border-accent/50 disabled:opacity-60"
        >
          Refresh
        </button>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-950/40 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-zinc-400">Loading reports…</p>
      ) : reports.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-400">
          No reports have been filed.
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <article
              key={report.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <a
                    href={`/vehicles/${report.vehicle.uid}`}
                    className="font-semibold text-zinc-100 hover:text-accent"
                  >
                    {report.vehicle.brand} {report.vehicle.model}
                  </a>
                  <p className="mt-1 text-xs text-zinc-500">
                    Chassis: {report.vehicle.chassisNumber}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    report.status === "PENDING"
                      ? "bg-amber-950 text-amber-300"
                      : report.status === "UPHELD"
                        ? "bg-red-950 text-red-300"
                        : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {report.status}
                </span>
              </div>
              <h3 className="mt-4 font-medium text-zinc-100">{report.title}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                {report.description}
              </p>
              {report.proofFiles.length > 0 && (
                <section className="mt-4">
                  <h4 className="text-sm font-medium text-zinc-300">
                    Submitted proof
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {report.proofFiles.map((file) =>
                      file.toLowerCase().endsWith(".pdf") ? (
                        <a
                          key={file}
                          href={`/api/reports/files/${encodeURIComponent(file)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-accent hover:border-accent/60"
                        >
                          View PDF proof
                        </a>
                      ) : (
                        <a
                          key={file}
                          href={`/api/reports/files/${encodeURIComponent(file)}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Open submitted proof image in a new tab"
                          className="overflow-hidden rounded-lg border border-zinc-700 hover:border-accent/60"
                        >
                          <Image
                            src={`/api/reports/files/${encodeURIComponent(file)}`}
                            alt="Submitted proof"
                            width={180}
                            height={140}
                            unoptimized
                            className="h-28 w-36 object-cover"
                          />
                        </a>
                      ),
                    )}
                  </div>
                </section>
              )}
              <div className="mt-4 grid gap-3 text-xs text-zinc-400 sm:grid-cols-2">
                <p>
                  Reporter: {report.reporter.name || report.reporter.phone} ·{" "}
                  {report.reporter.phone} · {report.reporter.dealership}
                </p>
                <p>
                  Vehicle owner:{" "}
                  {report.vehicle.owner?.name ||
                    report.vehicle.owner?.phone ||
                    "Unknown"}{" "}
                  · {report.vehicle.owner?.phone || "No account phone"}
                </p>
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                Filed {new Date(report.createdAt).toLocaleString()}
                {report.resolvedAt &&
                  ` · Resolved ${new Date(report.resolvedAt).toLocaleString()}`}
                {report.resolvedBy &&
                  ` by ${report.resolvedBy.name || report.resolvedBy.phone}`}
              </p>
              {report.status === "PENDING" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={workingId === report.id}
                    onClick={() => void resolve(report, "DISMISSED")}
                    className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-accent/50 disabled:opacity-50"
                  >
                    Dismiss and restore listing
                  </button>
                  <button
                    type="button"
                    disabled={workingId === report.id}
                    onClick={() => void resolve(report, "UPHELD")}
                    className="rounded-lg border border-red-900 px-3 py-2 text-sm text-red-300 hover:bg-red-950/50 disabled:opacity-50"
                  >
                    Uphold and remove listing
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
