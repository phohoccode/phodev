'use client';

import type { Category, ProductFilters } from '@/types/product';
import { Input } from '@/components/ui/input';

interface FilterSidebarProps {
  categories: Category[];
  technologies: string[];
  filters: ProductFilters;
  onChange: (filters: ProductFilters) => void;
}

export function FilterSidebar({ categories, technologies, filters, onChange }: FilterSidebarProps) {
  return (
    <aside className="neo-panel h-fit p-4">
      <div className="flex items-center justify-between gap-3 border-b-2 border-black pb-3">
        <h2 className="text-lg font-black uppercase text-black">Filters</h2>
        <button
          type="button"
          className="border-2 border-black bg-surface px-2 py-1 text-xs font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch"
          onClick={() =>
            onChange({
              keyword: '',
              category: 'all',
              technology: 'all',
              minPrice: '',
              maxPrice: '',
              rating: '',
              sort: 'latest',
            })
          }
        >
          Reset
        </button>
      </div>

      <div className="mt-5 grid gap-5">
        <label className="grid gap-2">
          <span className="neo-label">Category</span>
          <select
            value={filters.category}
            onChange={(event) => onChange({ ...filters, category: event.target.value })}
            className="neo-select"
          >
            <option value="all">All</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2">
          <span className="neo-label">Technology</span>
          <select
            value={filters.technology}
            onChange={(event) => onChange({ ...filters, technology: event.target.value })}
            className="neo-select"
          >
            <option value="all">All</option>
            {technologies.map((technology) => (
              <option key={technology} value={technology}>
                {technology}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span className="neo-label">Khoảng giá</span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Input
              type="number"
              min="0"
              placeholder="Min"
              value={filters.minPrice}
              onChange={(event) => onChange({ ...filters, minPrice: event.target.value })}
            />
            <Input
              type="number"
              min="0"
              placeholder="Max"
              value={filters.maxPrice}
              onChange={(event) => onChange({ ...filters, maxPrice: event.target.value })}
            />
          </div>
        </div>

        <label className="grid gap-2">
          <span className="neo-label">Đánh giá</span>
          <select
            value={filters.rating}
            onChange={(event) => onChange({ ...filters, rating: event.target.value })}
            className="neo-select"
          >
            <option value="">All</option>
            <option value="5">5 stars</option>
            <option value="4">4+ stars</option>
            <option value="3">3+ stars</option>
            <option value="2">2+ stars</option>
            <option value="1">1+ stars</option>
          </select>
        </label>
      </div>
    </aside>
  );
}
