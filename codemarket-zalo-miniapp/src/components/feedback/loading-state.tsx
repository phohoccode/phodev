import { Box, Spinner, Text } from "zmp-ui";

type LoadingVariant = "default" | "grid" | "list" | "detail";

export function LoadingState({ label = "Đang tải...", variant = "default" }: { label?: string; variant?: LoadingVariant }) {
  if (variant !== "default") {
    return <Box className={`loading-layout loading-layout--${variant}`} aria-label={label}>{variant === "grid" ? Array.from({ length: 4 }, (_, index) => <span className="skeleton-card" key={index}><span className="skeleton-card__image" /><span className="skeleton-card__line skeleton-card__line--wide" /><span className="skeleton-card__line" /><span className="skeleton-card__line skeleton-card__line--short" /></span>) : Array.from({ length: variant === "list" ? 3 : 1 }, (_, index) => <span className="skeleton-row" key={index}><span className="skeleton-row__image" /><span className="skeleton-row__body"><span className="skeleton-card__line skeleton-card__line--wide" /><span className="skeleton-card__line" /><span className="skeleton-card__line skeleton-card__line--short" /></span></span>)}</Box>;
  }
  return <Box className="feedback-state" textAlign="center"><Spinner visible /><Text size="small" className="feedback-state__label">{label}</Text></Box>;
}
