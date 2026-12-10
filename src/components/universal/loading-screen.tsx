import { LoaderCircle } from "lucide-react";
import Image from "next/image";

type LoadingScreenProps = {
  title?: string;
  message?: string;
  compact?: boolean;
};

export default function LoadingScreen({
  title = "Loading your page",
  message = "Getting everything ready…",
  compact = false,
}: LoadingScreenProps) {
  const content = (
    <output
      aria-live="polite"
      className={`flex w-full flex-col items-center rounded-2xl border border-black bg-zinc-300 text-center ${
        compact ? "px-5 py-6" : "max-w-sm px-8 py-10 shadow-xl"
      }`}
    >
      <Image
        alt=""
        aria-hidden="true"
        className="h-10 w-28 object-cover"
        height={40}
        priority
        src="/logo.svg"
        width={112}
      />
      <LoaderCircle
        aria-hidden="true"
        className="mt-8 size-8 animate-spin text-accent motion-reduce:animate-none"
        strokeWidth={2}
      />
      <p className="mt-4 text-base font-semibold text-zinc-950">{title}</p>
      <p className="mt-2 text-sm text-zinc-700">{message}</p>
    </output>
  );

  if (compact) return content;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-400 px-5">
      {content}
    </main>
  );
}
