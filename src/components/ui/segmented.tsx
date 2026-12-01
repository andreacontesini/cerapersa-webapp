"use client";

import { cn } from "@/lib/utils";

/** Scelta tra poche opzioni (es. Contanti / SumUp): una barra unica con l'opzione scelta in evidenza. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
  disabled,
  className,
}: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-linea bg-muted p-1",
        disabled && "opacity-45",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md font-medium transition-[color,background-color,box-shadow] duration-150 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
              size === "md" ? "h-9 text-base max-md:h-11" : "h-7 px-2.5 text-sm max-md:h-9",
              active
                ? "bg-antracite text-crema shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(59_55_56/0.25)]"
                : "text-muted-foreground hover:bg-white/70 hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
