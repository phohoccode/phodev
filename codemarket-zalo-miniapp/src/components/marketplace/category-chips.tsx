import { Button } from "zmp-ui";
import type { MarketplaceCategory } from "@/services/marketplace";

export function CategoryChips({
  categories,
  selected,
  onSelect,
}: {
  categories: MarketplaceCategory[];
  selected?: string;
  onSelect: (slug?: string) => void;
}) {
  return (
    <div
      className="scrollbar-none -mx-0.5 flex gap-2 overflow-x-auto px-0 py-0.5 pb-1"
      role="group"
      aria-label="Danh mục sản phẩm"
    >
      <Button
        className="min-h-9 shrink-0"
        size="small"
        variant={!selected ? "primary" : "secondary"}
        aria-pressed={!selected}
        onClick={() => onSelect(undefined)}
      >
        Tất cả
      </Button>
      {categories.map((category) => (
        <Button
          className="min-h-9 shrink-0"
          key={category.id}
          size="small"
          variant={selected === category.slug ? "primary" : "secondary"}
          aria-pressed={selected === category.slug}
          onClick={() => onSelect(category.slug)}
        >
          {category.name}
        </Button>
      ))}
    </div>
  );
}
