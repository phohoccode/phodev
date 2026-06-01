import { formatStatus } from "@/lib/utils";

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
    value === "resolved"
      ? "bg-grass"
      : value === "pending" || value === "draft" || value === "open" || value === "reviewing" || value === "in_review"
        ? "bg-acid"
        : value === "blocked" || value === "rejected" || value === "cancelled"
          ? "bg-punch"
          : "bg-paper";

  const badgeLabel = label || formatStatus(value);

  return (
    <span
      className={`inline-flex max-w-full whitespace-nowrap min-w-0 items-center border-2 border-black ${bg} px-2 py-1 text-xs font-black uppercase leading-tight shadow-brutal-sm`}
      title={label}
    >
      {badgeLabel}
    </span>
  );
}
