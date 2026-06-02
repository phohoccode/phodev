import { formatStatus } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  EyeOff,
  LoaderCircle,
  XCircle,
} from "lucide-react";

interface StatusBadgeProps {
  value: string;
  label?: string;
}

export function StatusBadge({ value, label }: StatusBadgeProps) {
  const bg =
    value === "approved" ||
    value === "paid" ||
    value === "active" ||
    value === "visible" ||
    value === "resolved" ||
    value === "available" ||
    value === "released"
      ? "bg-grass"
      : value === "pending" ||
          value === "draft" ||
          value === "open" ||
          value === "reviewing" ||
          value === "in_review" ||
          value === "held" ||
          value === "hold"
        ? "bg-acid"
        : value === "blocked" ||
            value === "rejected" ||
            value === "cancelled" ||
            value === "failed"
          ? "bg-punch"
          : "bg-paper";

  const badgeLabel = label || formatStatus(value);
  const normalizedValue = value.toLowerCase();
  const Icon =
    normalizedValue === "approved" ||
    normalizedValue === "paid" ||
    normalizedValue === "active" ||
    normalizedValue === "visible" ||
    normalizedValue === "resolved" ||
    normalizedValue === "available" ||
    normalizedValue === "released"
      ? CheckCircle
      : normalizedValue === "pending" ||
          normalizedValue === "draft" ||
          normalizedValue === "open"
        ? Clock
        : normalizedValue === "reviewing" || normalizedValue === "in_review"
          ? LoaderCircle
          : normalizedValue === "hidden" || normalizedValue === "inactive"
            ? EyeOff
            : normalizedValue === "held" || normalizedValue === "hold"
              ? AlertTriangle
              : normalizedValue === "blocked" ||
                  normalizedValue === "rejected" ||
                  normalizedValue === "cancelled" ||
                  normalizedValue === "failed"
                ? XCircle
                : null;

  return (
    <span
      className={`inline-flex max-w-full whitespace-nowrap min-w-0 items-center gap-1.5 border-2 border-black ${bg} px-2 py-1 text-xs font-black uppercase leading-tight shadow-brutal-sm`}
      title={label}
    >
      {Icon ? <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}
      {badgeLabel}
    </span>
  );
}
