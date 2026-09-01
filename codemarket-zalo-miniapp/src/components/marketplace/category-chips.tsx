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
      className="scrollbar-none min-w-0 overflow-x-auto overscroll-x-contain pb-1"
      role="group"
      aria-label="Danh mục sản phẩm"
    >
      <div className="flex w-max min-w-full gap-2 py-0.5">
        <Button
          className="min-h-9 shrink-0 whitespace-nowrap"
          size="small"
          variant={!selected ? "primary" : "secondary"}
          aria-pressed={!selected}
          onClick={() => onSelect(undefined)}
        >
          Tất cả
        </Button>
        {categories.map((category) => (
          <Button
            className="min-h-9 shrink-0 whitespace-nowrap"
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
    </div>
  );
}
