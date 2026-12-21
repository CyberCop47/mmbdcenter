"use client";

import Image from "next/image";
import { useSiteBranding } from "@/components/universal/site-branding-provider";

export default function AuthBrand() {
  const { siteName, logoUrl } = useSiteBranding();

  return (
    <div className="mx-auto h-16 w-32 overflow-hidden rounded-xl border border-outline bg-[#1c1c1c] shadow-sm">
      <Image
        src={logoUrl}
        alt={siteName}
        width={2000}
        height={2000}
        priority
        unoptimized
        className="size-full object-cover"
      />
    </div>
  );
}
