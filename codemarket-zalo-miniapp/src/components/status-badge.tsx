export type StatusVariant = "success" | "warning" | "danger" | "neutral" | "info";

export function StatusBadge({ label, variant = "neutral" }: { label: string; variant?: StatusVariant }) {
  return <span className={`status-badge status-badge--${variant}`}>{label}</span>;
}
