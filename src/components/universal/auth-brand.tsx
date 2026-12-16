import Image from "next/image";

export default function AuthBrand() {
  return (
    <div className="mx-auto h-16 w-32 overflow-hidden rounded-xl border border-outline bg-[#1c1c1c] shadow-sm">
      <Image
        src="/logo.svg"
        alt="Nitrous Auto"
        width={2000}
        height={2000}
        priority
        className="size-full object-cover"
      />
    </div>
  );
}
