import Link from "next/link";

export default function ForgetPage() {
  return (
    <div className="mx-auto w-full max-w-sm text-center">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          Reset your password
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          Password resets are handled manually for security. Please contact an
          administrator in person to verify your identity and reset your
          password.
        </p>
      </div>

      <p className="text-sm text-zinc-400">
        Remember your password?{" "}
        <Link
          href="/login"
          className="font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Return to sign in
        </Link>
      </p>
    </div>
  );
}
