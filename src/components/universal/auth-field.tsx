import type { LucideIcon } from "lucide-react";
import type { InputHTMLAttributes } from "react";

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  icon?: LucideIcon;
  wide?: boolean;
};

export default function AuthField({
  id,
  label,
  icon: Icon,
  wide = false,
  ...inputProps
}: AuthFieldProps) {
  return (
    <label
      htmlFor={id}
      className={`block text-sm font-medium text-secondary ${
        wide ? "sm:col-span-2" : ""
      }`}
    >
      {label}
      <span className="relative mt-2 block">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          />
        )}
        <input
          {...inputProps}
          id={id}
          className={`w-full rounded-xl border border-outline bg-input py-3 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 ${
            Icon ? "pl-10 pr-3" : "px-3"
          }`}
        />
      </span>
    </label>
  );
}
