import { Box, Spinner, Text } from "zmp-ui";

type LoadingVariant = "default" | "grid" | "list" | "detail";

export function LoadingState({
  label = "Đang tải...",
  variant = "default",
}: {
  label?: string;
  variant?: LoadingVariant;
}) {
  if (variant !== "default") {
    const containerClass =
      variant === "grid"
        ? "grid grid-cols-1 gap-3 xs:grid-cols-2"
        : "grid gap-3";
    const lineClass = "h-2.5 w-3/4 rounded-full bg-surface-muted";
    const shimmerClass =
      "animate-skeleton-shimmer bg-skeleton bg-skeleton-size";
    return (
      <Box
        className={containerClass}
        aria-label={label}
        role="status"
        aria-busy="true"
      >
        {variant === "grid"
          ? Array.from({ length: 4 }, (_, index) => (
              <span
                className="flex flex-col gap-2.5 overflow-hidden rounded-mini-md border border-line bg-surface p-2.5"
                key={index}
              >
                <span
                  className={`aspect-product w-full rounded-lg ${shimmerClass}`}
                />
                <span className={`${lineClass} w-full`} />
                <span className={lineClass} />
                <span className={`${lineClass} w-1/2`} />
              </span>
            ))
          : Array.from({ length: variant === "list" ? 3 : 1 }, (_, index) => (
              <span
                className="flex min-h-20 items-center gap-3 overflow-hidden rounded-mini-md border border-line bg-surface p-2.5"
                key={index}
              >
                <span
                  className={`h-16 w-16 shrink-0 rounded-lg ${shimmerClass}`}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <span className={`${lineClass} w-full`} />
                  <span className={lineClass} />
                  <span className={`${lineClass} w-1/2`} />
                </span>
              </span>
            ))}
      </Box>
    );
  }
  return (
    <Box
      className="flex flex-col items-center gap-2.5 px-5 py-10 text-center text-muted"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <Spinner visible />
      <Text size="small" className="w-full max-w-sm break-words leading-normal">
        {label}
      </Text>
    </Box>
  );
}
