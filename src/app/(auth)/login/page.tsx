"use client";

import { ArrowRight, Lock, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import AuthBrand from "@/components/universal/auth-brand";
import AuthField from "@/components/universal/auth-field";
import { useSiteBranding } from "@/components/universal/site-branding-provider";
import { normalizePhoneNumber } from "@/lib/phone";

export default function LoginPage() {
  const router = useRouter();
  const { siteName } = useSiteBranding();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalizePhoneNumber(phone), password }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Login failed. Check your details and try again.";
        setError(message);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="w-full max-w-md rounded-3xl border border-outline bg-surface p-6 shadow-xl shadow-slate-950/5 sm:p-9">
      <header className="mb-8 text-center">
        <AuthBrand />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Welcome back
        </h1>
        <p className="mt-2 text-sm text-muted">
          Sign in to your {siteName} account
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="phone"
          label="Phone number"
          icon={Phone}
          required
          type="tel"
          value={phone}
          onChange={(event) =>
            setPhone(normalizePhoneNumber(event.target.value))
          }
          placeholder="01700000000"
          autoComplete="tel"
        />
        <AuthField
          id="password"
          label="Password"
          icon={Lock}
          required
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
        />

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2.5 text-sm text-red-400"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign in"}
          {!loading && (
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          )}
        </button>
      </form>

      <div className="mt-6 flex flex-col gap-3 text-center text-sm text-muted">
        <p>
          Forgot your password?{" "}
          <Link
            href="/forget"
            className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Contact an administrator
          </Link>
        </p>
        <p>
          First time here?{" "}
          <Link
            href="/activate"
            className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Activate your account
          </Link>
        </p>
      </div>
    </section>
  );
}
