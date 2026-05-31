"use client";

import type { Category, ProductFilters } from "@/types/product";
import { cn } from "@/lib/utils";
import { VI } from "@/lib/i18n/vi";

interface CategoryTabsProps {
  categories: Category[];
  filters: ProductFilters;
  onChange: (filters: ProductFilters) => void;
}

export function CategoryTabs({
  categories,
  filters,
  onChange,
}: CategoryTabsProps) {
  const items = [{ id: "all", name: VI.NAV.ALL, slug: "all" }, ...categories];

  return (
    <div className="flex gap-2 overflow-x-auto pb-2">
      {items.map((category, index) => (
        <button
          key={category.id}
          type="button"
          onClick={() => onChange({ ...filters, category: category.slug })}
          className={cn(
            "min-w-fit border-2 border-black px-4 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5",
            filters.category === category.slug
              ? "bg-black text-white"
              : index % 3 === 0
                ? "bg-acid text-black"
                : index % 3 === 1
                  ? "bg-acid text-black"
                  : "bg-surface text-black",
          )}
        >
          {category.name}
        </button>
      ))}
    </div>
  );
}
