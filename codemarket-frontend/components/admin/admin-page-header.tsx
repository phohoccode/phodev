import type { ReactNode } from "react";

type AdminPageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  toolbar?: ReactNode;
  actions?: ReactNode;
  tone?: "paper" | "acid";
  className?: string;
};

/** Shared page-level header chrome; pages own all controls and business logic. */
export function AdminPageHeader({
  title,
  description,
  toolbar,
  actions,
  tone = "paper",
  className = "",
}: AdminPageHeaderProps) {
  const toneClass = tone === "acid" ? "bg-acid" : "bg-paper";
  return (
    <header className={`neo-panel mb-6 ${toneClass} p-6 ${className}`.trim()}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words neo-page-title">{title}</h1>
          {description ? (
            <div className="mt-2 font-semibold">{description}</div>
          ) : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      {toolbar ? <div className="mt-4">{toolbar}</div> : null}
    </header>
  );
}
