"use client";

import { useCallback, useEffect, useState } from "react";

type Report = {
  id: number;
  title: string;
  description: string;
  proofFiles: string[];
  status: "PENDING" | "DISMISSED" | "UPHELD" | "WITHDRAWN";
  createdAt: string;
  resolvedAt: string | null;
  vehicle: {
    uid: string;
    brand: string;
    model: string;
    chassisNumber: string;
  };
};

function proofUrl(reportId: number, index: number) {
  return `/api/reports/files/${reportId}/${index}`;
}

export default function MyReportsPanel() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/user/reports", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not load your reports.";
        setError(message);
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

  async function withdraw(report: Report) {
    setWorkingId(report.id);
    setError("");
    try {
      const response = await fetch(`/api/user/reports/${report.id}`, {
        method: "DELETE",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not withdraw this report.";
        setError(message);
        return;
      }
      setConfirmingId(null);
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
          <p className="text-sm font-medium text-accent">Dashboard</p>
          <h1 className="mt-2 text-3xl font-semibold">My reports</h1>
          <p className="mt-2 text-sm text-zinc-400">
            View the status of reports you submitted. Pending reports can be
            withdrawn.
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
          className="rounded-xl border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-zinc-400">Loading your reports…</p>
      ) : reports.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-400">
          You have not submitted any reports.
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
              <h2 className="mt-4 font-medium text-zinc-100">{report.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                {report.description}
              </p>
              {report.proofFiles.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.proofFiles.map((file, index) => (
                    <a
                      key={file}
                      href={proofUrl(report.id, index)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-accent hover:border-accent/60"
                    >
                      Open proof {index + 1}
                    </a>
                  ))}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
                <p className="text-xs text-zinc-500">
                  Submitted {new Date(report.createdAt).toLocaleString()}
                  {report.resolvedAt &&
                    ` · Updated ${new Date(report.resolvedAt).toLocaleString()}`}
                </p>
                {report.status === "PENDING" &&
                  (confirmingId === report.id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        disabled={workingId === report.id}
                        className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300"
                      >
                        Keep report
                      </button>
                      <button
                        type="button"
                        onClick={() => void withdraw(report)}
                        disabled={workingId === report.id}
                        className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-sm text-red-200 hover:bg-red-900/70 disabled:opacity-50"
                      >
                        {workingId === report.id
                          ? "Withdrawing…"
                          : "Confirm withdrawal"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(report.id)}
                      className="rounded-lg border border-red-900/70 px-3 py-2 text-sm text-red-300 hover:bg-red-950/50"
                    >
                      Withdraw report
                    </button>
                  ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
