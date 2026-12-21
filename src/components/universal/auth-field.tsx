import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import type { InputHTMLAttributes } from "react";
import { useState } from "react";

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
  type,
  ...inputProps
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputType = type === "password" && visible ? "text" : type;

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
          type={inputType}
          className={`w-full rounded-xl border border-outline bg-input py-3 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 ${
            Icon ? "pl-10" : "px-3"
          } ${type === "password" ? "pr-11" : "pr-3"}`}
        />
        {type === "password" && (
          <button
            type="button"
            aria-label={
              visible
                ? `Hide ${label.toLowerCase()}`
                : `Show ${label.toLowerCase()}`
            }
            aria-pressed={visible}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {visible ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        )}
      </span>
    </label>
  );
}
