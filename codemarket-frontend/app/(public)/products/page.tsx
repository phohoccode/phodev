import type { Metadata } from 'next';
import { ProductCatalog } from '@/components/product/product-catalog';
import { categories, products } from '@/lib/mock-data';

export const metadata: Metadata = {
  title: 'Products',
};

export default function ProductsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Marketplace</p>
        <h1 className="mt-2 text-4xl font-black uppercase leading-none text-black">All products</h1>
        <p className="mt-3 max-w-2xl text-sm font-bold leading-6 text-black">
          Search, filter, sort and compare source code, frontend templates, backend scripts, plugins and starter kits.
        </p>
      </div>
      <ProductCatalog products={products} categories={categories} />
    </div>
  );
}
