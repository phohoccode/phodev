import { Button } from "zmp-ui";
import type { MarketplaceCategory } from "@/services/marketplace";

export function CategoryChips({ categories, selected, onSelect }: { categories: MarketplaceCategory[]; selected?: string; onSelect: (slug?: string) => void }) {
  return <div className="market-category-chips"><Button size="small" variant={!selected ? "primary" : "secondary"} onClick={() => onSelect(undefined)}>Tất cả</Button>{categories.map((category) => <Button key={category.id} size="small" variant={selected === category.slug ? "primary" : "secondary"} onClick={() => onSelect(category.slug)}>{category.name}</Button>)}</div>;
}
