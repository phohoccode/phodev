'use client';

import { memo } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Category, ProductFilters } from '@/types/product';
import { Input } from '@/components/ui/input';
import type { TechnologyOption } from '@/lib/technology';

interface FilterSidebarProps {
  categories: Category[];
  technologies: TechnologyOption[];
  filters: ProductFilters;
  priceDraft: Pick<ProductFilters, 'minPrice' | 'maxPrice'>;
  onChange: (filters: ProductFilters) => void;
  onPriceDraftChange: (price: Pick<ProductFilters, 'minPrice' | 'maxPrice'>) => void;
}

function FilterSidebarComponent({
  categories,
  technologies,
  filters,
  priceDraft,
  onChange,
  onPriceDraftChange,
}: FilterSidebarProps) {
  return (
    <aside className="neo-panel h-fit p-4">
      <div className="flex items-center justify-between gap-3 border-b-2 border-black pb-3">
        <h2 className="text-lg font-black uppercase text-black">Lọc</h2>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 border-2 border-black bg-surface px-2 py-1 text-xs font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch"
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
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
          Làm mới
        </button>
      </div>

      <div className="mt-5 grid gap-5">
        <label className="grid gap-2">
          <span className="neo-label">Thể loại</span>
          <select
            value={filters.category}
            onChange={(event) => onChange({ ...filters, category: event.target.value })}
            className="neo-select"
          >
            <option value="all">Tất cả</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2">
          <span className="neo-label">Công nghệ</span>
          <select
            value={filters.technology}
            onChange={(event) => onChange({ ...filters, technology: event.target.value })}
            className="neo-select"
          >
            <option value="all">Tất cả</option>
            {technologies.map((technology) => (
              <option key={technology.value} value={technology.value}>
                {technology.label}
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
            placeholder="Tối thiểu"
              value={priceDraft.minPrice}
              onChange={(event) => onPriceDraftChange({ ...priceDraft, minPrice: event.target.value })}
            />
            <Input
              type="number"
              min="0"
            placeholder="Tối đa"
              value={priceDraft.maxPrice}
              onChange={(event) => onPriceDraftChange({ ...priceDraft, maxPrice: event.target.value })}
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
            <option value="">Tất cả</option>
            <option value="5">5 sao</option>
            <option value="4">4+ sao</option>
            <option value="3">3+ sao</option>
            <option value="2">2+ sao</option>
            <option value="1">1+ sao</option>
          </select>
        </label>
      </div>
    </aside>
  );
}

export const FilterSidebar = memo(FilterSidebarComponent);
