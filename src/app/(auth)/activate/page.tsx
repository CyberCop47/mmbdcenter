"use client";

import { ArrowRight, Check, Lock, Phone, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import AuthBrand from "@/components/universal/auth-brand";
import AuthField from "@/components/universal/auth-field";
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
        router.push("/");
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
      <output className="w-full max-w-md rounded-3xl border border-outline bg-surface p-8 text-center shadow-xl shadow-slate-950/5 sm:p-10">
        <AuthBrand />
        <span className="mx-auto mt-8 flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <Check aria-hidden="true" className="size-7" strokeWidth={2.5} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">
          Account activated
        </h1>
        <p className="mt-2 text-sm text-muted">
          Signing you in and opening your account…
        </p>
      </output>
    );
  }

  return (
    <section className="w-full max-w-2xl rounded-3xl border border-outline bg-surface p-6 shadow-xl shadow-slate-950/5 sm:p-9">
      <header className="mb-8 text-center">
        <AuthBrand />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Activate your account
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted">
          Ask your administrator for an activation code in person before
          continuing.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <AuthField
            id="name"
            label="Your name"
            icon={User}
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Enter your name"
            autoComplete="name"
          />
          <AuthField
            id="phone"
            label="Phone number"
            icon={Phone}
            required
            type="tel"
            maxLength={32}
            value={phone}
            onChange={(event) =>
              setPhone(normalizePhoneNumber(event.target.value))
            }
            placeholder="01700000000"
            autoComplete="tel"
          />
          <AuthField
            id="activationCode"
            label="Activation code"
            wide
            required
            maxLength={43}
            value={activationCode}
            onChange={(event) => setActivationCode(event.target.value)}
            placeholder="Code provided by your administrator"
            autoComplete="one-time-code"
          />
          <AuthField
            id="password"
            label="Set password"
            icon={Lock}
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
          />
          <AuthField
            id="confirm"
            label="Confirm password"
            icon={Lock}
            required
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="Re-enter password"
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
          />
        </div>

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
          {loading ? "Activating…" : "Activate account"}
          {!loading && (
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already activated?{" "}
        <Link
          href="/login"
          className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
