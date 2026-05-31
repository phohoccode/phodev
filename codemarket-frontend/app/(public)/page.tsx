import Link from 'next/link';
import { ArrowRight, Box, Code2, Plug, Star, TrendingUp } from 'lucide-react';
import { ProductCard } from '@/components/product/product-card';
import { HeroSearch } from '@/components/product/hero-search';
import { ProductPreview } from '@/components/product/product-preview';
import { Badge } from '@/components/ui/badge';
import { buttonClassName } from '@/components/ui/button';
import { categories, featuredProducts, products } from '@/lib/mock-data';

const stats = [
  { label: 'Digital products', value: '1.2K+' },
  { label: 'Active sellers', value: '180+' },
  { label: 'Avg rating', value: '4.8/5' },
];

export default function HomePage() {
  const latestProducts = [...products].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 3);
  const bestSellers = [...products].sort((a, b) => b.salesCount - a.salesCount).slice(0, 3);
  const topRated = [...products].sort((a, b) => b.averageRating - a.averageRating).slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <section className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-center">
        <div className="border-2 border-black bg-cyber p-6 shadow-brutal-lg sm:p-8">
          <Badge className="bg-acid">Source code marketplace</Badge>
          <h1 className="mt-5 max-w-3xl text-5xl font-black uppercase leading-[0.95] text-black sm:text-6xl">
            Build faster. Buy clean code.
          </h1>
          <p className="mt-5 max-w-2xl text-base font-bold leading-7 text-black">
            CodeMarket ban source code, template, plugin, dashboard, backend script va san pham so cho developer.
          </p>
          <HeroSearch />
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/products" className={buttonClassName('pink')}>
              Browse products
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/register" className={buttonClassName('secondary')}>
              Create account
            </Link>
          </div>
        </div>

        <div className="neo-card bg-paper p-4">
          <ProductPreview product={featuredProducts[0]} />
          <div className="mt-4 grid grid-cols-3 gap-2">
            {stats.map((item, index) => (
              <div key={item.label} className={index === 1 ? 'border-2 border-black bg-acid p-3' : 'border-2 border-black bg-white p-3'}>
                <p className="text-xl font-black text-black">{item.value}</p>
                <p className="mt-1 text-xs font-bold uppercase text-muted">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-12">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-black uppercase text-black">Featured categories</p>
            <h2 className="text-3xl font-black uppercase text-black">Pick your build type</h2>
          </div>
          <Link href="/products" className="font-black uppercase underline decoration-4 underline-offset-4">
            All
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category, index) => {
            const icons = [Code2, Box, Plug, TrendingUp];
            const colors = ['bg-acid', 'bg-punch', 'bg-cyber', 'bg-grass'];
            const Icon = icons[index % icons.length];
            return (
              <Link key={category.id} href={`/categories/${category.slug}`} className="neo-card-hover p-5">
                <span className={`grid h-12 w-12 place-items-center border-2 border-black ${colors[index]} shadow-brutal-sm`}>
                  <Icon className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-xl font-black uppercase text-black">{category.name}</h3>
                <p className="mt-2 text-sm font-semibold leading-6 text-muted">{category.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-12">
        <div className="mb-5 flex items-center justify-between gap-4 border-b-2 border-black pb-3">
          <h2 className="text-3xl font-black uppercase text-black">Latest drops</h2>
          <Star className="h-8 w-8 fill-acid text-black" />
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {latestProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="mb-5 text-3xl font-black uppercase text-black">Best sellers</h2>
          <div className="grid gap-4">
            {bestSellers.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-5 text-3xl font-black uppercase text-black">Top rated</h2>
          <div className="grid gap-4">
            {topRated.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
