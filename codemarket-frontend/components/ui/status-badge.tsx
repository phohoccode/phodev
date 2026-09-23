import type { LucideIcon } from "lucide-react";
import { getStatusPresentation, type StatusDomain, type StatusPresentation, type StatusVariant } from "@/lib/status-presentation";

export type { StatusDomain, StatusPresentation, StatusVariant };

export interface StatusBadgeProps {
  value: string;
  domain?: StatusDomain;
  label?: string;
  title?: string;
  presentation?: StatusPresentation;
  size?: "sm" | "md";
  showIcon?: boolean;
}

const VARIANT_CLASSES: Record<StatusVariant, string> = {
  success: "bg-grass",
  warning: "bg-acid",
  danger: "bg-punch",
  info: "bg-cyber",
  neutral: "bg-paper",
};

export function StatusBadge({
  value,
  domain,
  label,
  title,
  presentation,
  size = "sm",
  showIcon = true,
}: StatusBadgeProps) {
  const mapped = presentation ?? getStatusPresentation(domain, value);
  const badgeLabel = label ?? mapped?.label ?? "Không xác định";
  const Icon: LucideIcon | undefined = mapped?.icon;
  const sizeClasses = size === "md" ? "px-3 py-1.5 text-sm" : "px-2 py-1 text-xs";

  return (
    <span
      className={`inline-flex justify-self-start max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap border-2 border-black ${VARIANT_CLASSES[mapped?.variant ?? "neutral"]} ${sizeClasses} font-black uppercase leading-tight shadow-brutal-sm`}
      title={title ?? badgeLabel}
    >
      {showIcon && Icon ? <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}
      {badgeLabel}
    </span>
  );
}
