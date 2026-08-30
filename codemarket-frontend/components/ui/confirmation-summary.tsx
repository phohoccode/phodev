import type { ReactNode } from "react";

interface ConfirmationSummaryItem {
  label: string;
  value: ReactNode;
}

interface ConfirmationSummaryProps {
  items: ConfirmationSummaryItem[];
  consequence?: ReactNode;
}

export function ConfirmationSummary({
  items,
  consequence,
}: ConfirmationSummaryProps) {
  return (
    <div className="grid gap-3">
      <dl className="grid gap-2 border-2 border-black bg-paper p-3 text-sm shadow-brutal-sm">
        {items.map((item) => (
          <div
            key={item.label}
            className="grid min-w-0 gap-1 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)] sm:gap-3"
          >
            <dt className="font-black uppercase text-muted">{item.label}</dt>
            <dd className="min-w-0 break-words font-bold text-black sm:text-right">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {consequence ? (
        <div className="border-2 border-black bg-acid p-3 text-sm font-bold leading-6 text-black shadow-brutal-sm">
          {consequence}
        </div>
      ) : null}
    </div>
  );
}
