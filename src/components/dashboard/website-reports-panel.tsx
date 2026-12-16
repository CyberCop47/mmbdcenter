"use client";

import { useCallback, useEffect, useState } from "react";

type WebsiteReport = {
  id: number;
  title: string;
  description: string;
  status: "PENDING" | "RESOLVED" | "DISMISSED" | "WITHDRAWN";
  createdAt: string;
  resolvedAt: string | null;
  reporter?: {
    name: string | null;
    phone: string;
    dealership: string;
  };
};

export default function WebsiteReportsPanel({ isAdmin }: { isAdmin: boolean }) {
  const [reports, setReports] = useState<WebsiteReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        isAdmin ? "/api/admin/website-reports" : "/api/user/website-reports",
        { cache: "no-store" },
      );
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not load website reports.";
        setError(message);
        return;
      }
      const data = result as { reports?: WebsiteReport[] };
      setReports(data.reports ?? []);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function updateReport(
    report: WebsiteReport,
    action: "resolve" | "withdraw",
  ) {
    setWorkingId(report.id);
    setError("");
    try {
      const response = await fetch(
        isAdmin
          ? `/api/admin/website-reports/${report.id}`
          : `/api/user/website-reports/${report.id}`,
        {
          method: isAdmin ? "PATCH" : "DELETE",
          ...(isAdmin
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  status: action === "resolve" ? "RESOLVED" : "DISMISSED",
                }),
              }
            : {}),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not update website report.";
        setError(message);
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
    <section className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-accent">
            {isAdmin ? "Administration" : "Dashboard"}
          </p>
          <h2 className="mt-1 text-2xl font-semibold">Website issue reports</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {isAdmin
              ? "Review feedback and reported website problems."
              : "Track issues you have reported about the website."}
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
        <p className="text-sm text-zinc-400">Loading website reports…</p>
      ) : reports.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-400">
          No website issues have been reported.
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <article
              key={report.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="font-semibold text-zinc-100">{report.title}</h3>
                <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300">
                  {report.status}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                {report.description}
              </p>
              {isAdmin && report.reporter && (
                <p className="mt-3 text-xs text-zinc-400">
                  Reported by {report.reporter.name || report.reporter.phone} ·{" "}
                  {report.reporter.phone} · {report.reporter.dealership}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
                <p className="text-xs text-zinc-500">
                  Submitted {new Date(report.createdAt).toLocaleString()}
                  {report.resolvedAt &&
                    ` · Updated ${new Date(report.resolvedAt).toLocaleString()}`}
                </p>
                {report.status === "PENDING" && (
                  <button
                    type="button"
                    disabled={workingId === report.id}
                    onClick={() =>
                      void updateReport(
                        report,
                        isAdmin ? "resolve" : "withdraw",
                      )
                    }
                    className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-accent/50 disabled:opacity-50"
                  >
                    {workingId === report.id
                      ? "Updating…"
                      : isAdmin
                        ? "Mark resolved"
                        : "Withdraw report"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
