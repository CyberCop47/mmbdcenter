"use client";

import { ArrowRight, Lock, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { normalizePhoneNumber } from "@/lib/phone";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: normalizePhoneNumber(phone), password }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(data.error || "Login failed");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="flex h-full w-full items-center justify-center bg-zinc-950 px-6 py-12 text-zinc-50 rounded-2xl">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent/10">
            <span className="text-lg font-bold tracking-tight text-zinc-950">
              N
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sign in to Nitrous Auto
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            Enter your phone number and password
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
              <input
                id="password"
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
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
            {loading ? "Signing in…" : "Sign in"}
            {!loading && (
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-zinc-500">
          Forgot your password?{" "}
          <Link
            href="/forget"
            className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Contact an administrator
          </Link>
        </p>

        <p className="mt-8 text-center text-sm text-zinc-500">
          First time here?{" "}
          <Link
            href="/activate"
            className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Activate your account
          </Link>
        </p>
      </div>
    </main>
  );
}
