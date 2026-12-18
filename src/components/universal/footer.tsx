"use client";

import { AlertTriangle, Mail, X } from "lucide-react";
import { useState } from "react";

export default function Footer() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  async function submitReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/website-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Could not submit your report.";
        setError(message);
        return;
      }
      setTitle("");
      setDescription("");
      setSuccess("Thanks. Your website issue was submitted for review.");
      setOpen(false);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <footer className="border-t border-zinc-800/80 bg-zinc-950/80">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-5 text-xs sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
          <p className="inline-flex items-center gap-2 text-zinc-400">
            <Mail aria-hidden="true" className="size-3.5 text-accent/80" />
            <span className="font-medium text-zinc-200">Kernax</span>
            <span>cybercop474373@gmail.com</span>
          </p>
          <p className="inline-flex items-center gap-2 text-zinc-400">
            <Mail aria-hidden="true" className="size-3.5 text-accent/80" />
            <span className="font-medium text-zinc-200">Studio Zenith</span>
            <span>al.sanzid.business@gmail.com</span>
          </p>
        </div>
        <div className="flex items-center gap-2 text-zinc-400">
          <AlertTriangle
            aria-hidden="true"
            className="size-3.5 text-accent/80"
          />
          <span>Something not right?</span>
          <button
            type="button"
            onClick={() => {
              setError("");
              setOpen(true);
            }}
            className="font-semibold text-zinc-200 underline decoration-zinc-600 underline-offset-4 transition hover:text-accent hover:decoration-accent"
          >
            Let us know
          </button>
        </div>
      </div>
      {success && (
        <output className="mx-auto block max-w-[1600px] px-4 pb-3 text-xs text-emerald-700 sm:px-6 lg:px-8">
          {success}
        </output>
      )}
      {error && !open && (
        <p
          role="alert"
          className="mx-auto max-w-[1600px] px-4 pb-3 text-xs text-red-600 sm:px-6 lg:px-8"
        >
          {error}
        </p>
      )}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close website report"
            onClick={() => setOpen(false)}
            className="absolute inset-0 size-full"
          />
          <form
            onSubmit={submitReport}
            className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl sm:p-6"
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-medium text-accent">
                  <AlertTriangle aria-hidden="true" className="size-4" />
                  Website feedback
                </p>
                <h2 className="mt-1 text-xl font-semibold text-zinc-100">
                  Report a problem
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close website report"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-zinc-900 hover:bg-zinc-200"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>
            <label className="block text-sm font-medium text-zinc-300">
              Title
              <input
                required
                minLength={3}
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Broken filter, layout issue..."
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-accent"
              />
            </label>
            <label className="block text-sm font-medium text-zinc-300">
              Description
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={5}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe what happened and how to reproduce it."
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-accent"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-zinc-950 disabled:opacity-60"
            >
              {saving ? "Submitting…" : "Submit report"}
            </button>
          </form>
        </div>
      )}
    </footer>
  );
}
