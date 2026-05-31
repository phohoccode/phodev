'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingSkeleton } from '@/components/common/loading-skeleton';
import { Button } from '@/components/ui/button';
import { SORT_OPTIONS } from '@/lib/constants';
import { clamp } from '@/lib/utils';
import type { Category, Product, ProductFilters } from '@/types/product';
import { CategoryTabs } from './category-tabs';
import { FilterSidebar } from './filter-sidebar';
import { ProductGrid } from './product-grid';
import { SearchBar } from './search-bar';

const PAGE_SIZE = 6;

interface ProductCatalogProps {
  products: Product[];
  categories: Category[];
  initialCategory?: string;
}

export function ProductCatalog({ products, categories, initialCategory = 'all' }: ProductCatalogProps) {
  const [page, setPage] = useState(1);
  const [error] = useState('');
  const [isLoading] = useState(false);
  const [filters, setFilters] = useState<ProductFilters>({
    keyword: '',
    category: initialCategory,
    technology: 'all',
    minPrice: '',
    maxPrice: '',
    sort: 'latest',
  });

  const technologies = useMemo(
    () => Array.from(new Set(products.flatMap((product) => product.technologies))).sort(),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const keyword = filters.keyword.trim().toLowerCase();
    const minPrice = Number(filters.minPrice || 0);
    const maxPrice = Number(filters.maxPrice || Number.MAX_SAFE_INTEGER);

    const result = products.filter((product) => {
      const keywordMatched =
        !keyword ||
        product.title.toLowerCase().includes(keyword) ||
        product.shortDescription.toLowerCase().includes(keyword) ||
        product.technologies.join(' ').toLowerCase().includes(keyword) ||
        product.seller.shopName.toLowerCase().includes(keyword);
      const categoryMatched = filters.category === 'all' || product.category.slug === filters.category;
      const technologyMatched = filters.technology === 'all' || product.technologies.includes(filters.technology);
      const priceMatched = product.price >= minPrice && product.price <= maxPrice;

      return keywordMatched && categoryMatched && technologyMatched && priceMatched;
    });

    return result.sort((a, b) => {
      if (filters.sort === 'price_asc') return a.price - b.price;
      if (filters.sort === 'price_desc') return b.price - a.price;
      if (filters.sort === 'best_selling') return b.salesCount - a.salesCount;
      if (filters.sort === 'highest_rating') return b.averageRating - a.averageRating;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [filters, products]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = clamp(page, 1, totalPages);
  const visibleProducts = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function updateFilters(nextFilters: ProductFilters) {
    setFilters(nextFilters);
    setPage(1);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <FilterSidebar categories={categories} technologies={technologies} filters={filters} onChange={updateFilters} />

      <section className="min-w-0">
        <div className="neo-panel p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_220px]">
            <SearchBar value={filters.keyword} onChange={(keyword) => updateFilters({ ...filters, keyword })} />
            <select
              value={filters.sort}
              onChange={(event) =>
                updateFilters({ ...filters, sort: event.target.value as ProductFilters['sort'] })
              }
              className="neo-select"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4">
            <CategoryTabs categories={categories} filters={filters} onChange={updateFilters} />
          </div>
        </div>

        <div className="mt-5">
          {error ? <ErrorState message={error} /> : null}
          {isLoading ? <LoadingSkeleton /> : null}
          {!error && !isLoading && visibleProducts.length > 0 ? <ProductGrid products={visibleProducts} /> : null}
          {!error && !isLoading && visibleProducts.length === 0 ? <EmptyState /> : null}
        </div>

        <div className="neo-panel mt-6 flex items-center justify-between gap-3 p-3">
          <p className="text-sm font-black text-black">
            {visibleProducts.length}/{filteredProducts.length} items
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={safePage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              aria-label="Trang truoc"
              className="w-12 px-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="border-2 border-black bg-white px-3 py-3 text-sm font-black text-black shadow-brutal-sm">
              {safePage}/{totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={safePage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              aria-label="Trang sau"
              className="w-12 px-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
