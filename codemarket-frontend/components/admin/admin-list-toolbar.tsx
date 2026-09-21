import { Children, type FormEvent, type ReactNode } from "react";
import { Filter, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

type AdminListToolbarProps = {
  children: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReset?: () => void;
  canReset?: boolean;
  loading?: boolean;
  submitLabel?: string;
  resetLabel?: string;
  ariaLabel?: string;
};

/** Shared query-only toolbar for Admin list pages. Pages own filter semantics. */
export function AdminListToolbar({
  children,
  onSubmit,
  onReset,
  canReset = false,
  loading = false,
  submitLabel = "Lọc",
  resetLabel = "Xóa lọc",
  ariaLabel = "Bộ lọc danh sách",
}: AdminListToolbarProps) {
  const fields = Children.toArray(children);
  const [searchField, ...filterFields] = fields;
  const isFourFilterLayout = filterFields.length === 4;
  const desktopGridClass =
    filterFields.length === 0
      ? "lg:grid-cols-[minmax(0,1fr)_auto]"
      : filterFields.length === 1
        ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto]"
        : filterFields.length === 2
          ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_minmax(0,14rem)_auto]"
          : filterFields.length === 3
            ? "lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]"
            : isFourFilterLayout
              ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]"
              : "lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]";
  const searchPositionClass = isFourFilterLayout
    ? "sm:col-span-2 lg:col-span-2"
    : "sm:col-span-2 lg:col-span-1";
  const actionPositionClass =
    isFourFilterLayout
      ? "lg:col-start-3 lg:col-span-2 lg:row-start-2"
      : filterFields.length >= 4
        ? "lg:col-start-4"
        : "lg:col-span-1";

  return (
    <form
      onSubmit={onSubmit}
      aria-label={ariaLabel}
      aria-busy={loading}
      className={`grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-2 ${desktopGridClass}`}
    >
      {searchField ? (
        <div className={`min-w-0 ${searchPositionClass}`}>
          {searchField}
        </div>
      ) : null}

      {filterFields}

      <div
        className={`flex min-w-0 flex-wrap gap-2 sm:col-span-2 sm:justify-self-end lg:flex-nowrap ${actionPositionClass}`}
      >
        <Button
          type="submit"
          variant="pink"
          className="min-w-[7rem] flex-1 sm:flex-none"
          disabled={loading}
        >
          {loading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <Filter aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? "Đang lọc..." : submitLabel}
        </Button>
        {onReset ? (
          <Button
            type="button"
            variant="ghost"
            className="min-w-[7rem] flex-1 sm:flex-none"
            disabled={loading || !canReset}
            onClick={onReset}
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            {resetLabel}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function AdminFilterField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`grid min-w-0 w-full gap-1 ${className}`.trim()}>
      <span className="text-xs font-black uppercase text-muted">{label}</span>
      {children}
    </label>
  );
}

export const adminFilterControlClassName = "neo-select min-w-0 w-full";
