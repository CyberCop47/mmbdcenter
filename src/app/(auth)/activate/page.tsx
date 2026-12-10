"use client";

import { ArrowRight, Check, Lock, Phone, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizePhoneNumber } from "@/lib/phone";

export default function ActivatePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [activationCode, setActivationCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const linkedDetails = new URLSearchParams(window.location.hash.slice(1));
    const linkedPhone = linkedDetails.get("phone");
    const linkedCode = linkedDetails.get("activationCode");
    if (!linkedPhone || !linkedCode) return;

    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
    setPhone(normalizePhoneNumber(linkedPhone));
    setActivationCode(linkedCode);
  }, []);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activationCode,
          name,
          phone: normalizePhoneNumber(phone),
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Activation failed");
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/login");
        router.refresh();
      }, 1500);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-50">
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-500/20">
            <Check className="size-7 text-zinc-900" strokeWidth={2.5} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Account activated
          </h1>
          <p className="mt-2 text-sm text-zinc-500">Taking you to sign in…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-full w-full items-center justify-center bg-zinc-950 px-6 py-12 text-zinc-50 rounded-2xl">
      <div className="w-full">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            Activate your account
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            Ask your administrator for an activation code in person before
            continuing
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="name"
              className="block text-sm font-medium text-zinc-300"
            >
              Your name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
              <input
                id="name"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                autoComplete="name"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-200 py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder-zinc-600 outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="activationCode"
              className="block text-sm font-medium text-zinc-300"
            >
              Activation code
            </label>
            <input
              id="activationCode"
              required
              maxLength={43}
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value)}
              placeholder="Code provided by your administrator"
              autoComplete="one-time-code"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-200 px-3 py-2.5 text-sm text-zinc-950 placeholder-zinc-600 outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="phone"
              className="block text-sm font-medium text-zinc-300"
            >
              Phone number
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
              <input
                id="phone"
                required
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(normalizePhoneNumber(e.target.value))}
                placeholder="01700000000"
                autoComplete="tel"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-200 py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder-zinc-600 outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-zinc-300"
            >
              Set password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
              <input
                id="password"
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-200 py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder-zinc-600 outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirm"
              className="block text-sm font-medium text-zinc-300"
            >
              Confirm password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
              <input
                id="confirm"
                required
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-200 py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder-zinc-600 outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/15"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2.5 text-sm text-red-400"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="group flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Activating…" : "Activate account"}
            {!loading && (
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>
        </form>

        <p className="mt-8 text-center text-sm text-zinc-500">
          Already activated?{" "}
          <Link
            href="/login"
            className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
