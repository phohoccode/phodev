export type StatusVariant =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "info";

const variantClasses: Record<StatusVariant, string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-muted text-ink-soft",
  info: "bg-info-soft text-brand-strong",
};

export function StatusBadge({
  label,
  variant = "neutral",
}: {
  label: string;
  variant?: StatusVariant;
}) {
  return (
    <span
      className={`inline-flex min-h-7 min-w-0 max-w-full items-center justify-center break-words [overflow-wrap:anywhere] rounded-full px-2.5 text-center text-xs font-semibold leading-tight ${variantClasses[variant]}`}
    >
      {label}
    </span>
  );
}
