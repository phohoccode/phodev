import { formatStatus } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  EyeOff,
  LoaderCircle,
  XCircle,
  type LucideIcon,
} from "lucide-react";

interface StatusBadgeProps {
  value: string;
  label?: string;
  title?: string;
}

type StatusConfig = {
  bg: string;
  icon: LucideIcon;
};

const STATUS_CONFIG: Record<string, StatusConfig> = {
  approved: { bg: "bg-grass", icon: CheckCircle },
  paid: { bg: "bg-grass", icon: CheckCircle },
  active: { bg: "bg-grass", icon: CheckCircle },
  visible: { bg: "bg-grass", icon: CheckCircle },
  resolved: { bg: "bg-grass", icon: CheckCircle },
  available: { bg: "bg-grass", icon: CheckCircle },
  released: { bg: "bg-grass", icon: CheckCircle },
  completed: { bg: "bg-grass", icon: CheckCircle },
  reversed: { bg: "bg-grass", icon: CheckCircle },
  succeeded: { bg: "bg-grass", icon: CheckCircle },

  pending: { bg: "bg-acid", icon: Clock },
  draft: { bg: "bg-acid", icon: Clock },
  open: { bg: "bg-acid", icon: Clock },
  requested: { bg: "bg-acid", icon: Clock },
  processing: { bg: "bg-cyber", icon: LoaderCircle },

  reviewing: { bg: "bg-acid", icon: LoaderCircle },
  in_review: { bg: "bg-acid", icon: LoaderCircle },

  held: { bg: "bg-acid", icon: AlertTriangle },
  hold: { bg: "bg-acid", icon: AlertTriangle },
  manual_required: { bg: "bg-punch", icon: AlertTriangle },

  hidden: { bg: "bg-paper", icon: EyeOff },
  admin_hidden: { bg: "bg-punch", icon: EyeOff },
  inactive: { bg: "bg-paper", icon: EyeOff },
  skipped_referenced: { bg: "bg-paper", icon: EyeOff },

  blocked: { bg: "bg-punch", icon: XCircle },
  suspended: { bg: "bg-punch", icon: AlertTriangle },
  rejected: { bg: "bg-punch", icon: XCircle },
  cancelled: { bg: "bg-punch", icon: XCircle },
  failed: { bg: "bg-punch", icon: XCircle },
};

export function StatusBadge({ value, label, title }: StatusBadgeProps) {
  const normalizedValue = value.toLowerCase();
  const config = STATUS_CONFIG[normalizedValue];

  const bg = config?.bg ?? "bg-paper";
  const Icon = config?.icon;
  const badgeLabel = label || formatStatus(value);

  return (
    <span
      className={`inline-flex max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap border-2 border-black ${bg} px-2 py-1 text-xs font-black uppercase leading-tight shadow-brutal-sm`}
      title={title || badgeLabel}
    >
      {Icon ? (
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      ) : null}
      {badgeLabel}
    </span>
  );
}
