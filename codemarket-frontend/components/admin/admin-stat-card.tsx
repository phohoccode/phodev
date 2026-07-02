import { formatCompactCurrency } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface AdminStatCardProps {
  label: string;
  value: string | number;
  tone?: "yellow" | "blue" | "pink" | "green";
  icon?: LucideIcon;
}

const tones = {
  yellow: "bg-acid",
  blue: "bg-paper",
  pink: "bg-punch",
  green: "bg-grass",
};

export function AdminStatCard({
  label,
  value,
  tone = "yellow",
  icon: Icon,
}: AdminStatCardProps) {
  const rawValue = String(value);
  const numericCurrency = rawValue.match(/[₫đ]/i)
    ? Number(rawValue.replace(/[^\d-]/g, ""))
    : Number.NaN;
  const displayValue = Number.isFinite(numericCurrency)
    ? formatCompactCurrency(numericCurrency)
    : rawValue;

  return (
    <div className="min-w-0 border-2 border-black bg-surface p-4 shadow-brutal">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span
          className={`block h-2 w-16 border-2 border-black ${tones[tone]}`}
        />
        {Icon ? (
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center border-2 border-black ${tones[tone]} shadow-brutal-sm`}
          >
            <Icon aria-hidden="true" className="h-5 w-5" />
          </span>
        ) : null}
      </div>
      <p
        className="truncate text-xs font-black uppercase text-black"
        title={label}
      >
        {label}
      </p>
      <p
        className="mt-2 min-w-0 break-words text-lg font-black leading-tight tracking-tight text-black tabular-nums sm:text-2xl xl:text-3xl"
        title={rawValue}
      >
        {displayValue}
      </p>
    </div>
  );
}
