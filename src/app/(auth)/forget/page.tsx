import Link from "next/link";
import AuthBrand from "@/components/universal/auth-brand";

export default function ForgetPage() {
  return (
    <section className="w-full max-w-md rounded-3xl border border-outline bg-surface p-6 text-center shadow-xl shadow-slate-950/5 sm:p-9">
      <AuthBrand />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">
        Reset your password
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        Password resets are handled manually for security. Please contact an
        administrator in person to verify your identity and reset your password.
      </p>
      <p className="mt-7 text-sm text-muted">
        Remember your password?{" "}
        <Link
          href="/login"
          className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Return to sign in
        </Link>
      </p>
    </section>
  );
}
