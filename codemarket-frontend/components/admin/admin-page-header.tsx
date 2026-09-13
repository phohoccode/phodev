import type { ReactNode } from "react";

type AdminPageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  toolbar?: ReactNode;
  actions?: ReactNode;
  tone?: "paper" | "acid";
  compact?: boolean;
  className?: string;
};

/** Shared page-level header chrome; pages own all controls and business logic. */
export function AdminPageHeader({
  title,
  description,
  toolbar,
  actions,
  tone = "paper",
  compact = false,
  className = "",
}: AdminPageHeaderProps) {
  const toneClass = tone === "acid" ? "bg-acid" : "bg-paper";
  return (
    <header
      className={`neo-panel ${compact ? "mb-4 p-4 sm:p-5" : "mb-6 p-6"} ${toneClass} ${className}`.trim()}
    >
      <div
        className={
          compact
            ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"
            : "flex flex-wrap items-start justify-between gap-4"
        }
      >
        <div className="min-w-0">
          <h1
            className={
              compact ? "neo-page-title-compact" : "break-words neo-page-title"
            }
          >
            {title}
          </h1>
          {description ? (
            <div
              className={
                compact
                  ? "mt-1 max-w-2xl text-sm font-semibold leading-6 text-muted sm:text-base"
                  : "mt-2 font-semibold"
              }
            >
              {description}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className={compact ? "min-w-0" : "shrink-0"}>{actions}</div>
        ) : null}
      </div>
      {toolbar ? <div className="mt-4">{toolbar}</div> : null}
    </header>
  );
}
