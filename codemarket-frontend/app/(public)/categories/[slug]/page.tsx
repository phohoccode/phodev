import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductCatalog } from '@/components/product/product-catalog';
import { categories, findCategoryBySlug, products } from '@/lib/mock-data';

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return categories.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = findCategoryBySlug(slug);

  return {
    title: category?.name ?? 'Category',
    description: category?.description,
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = findCategoryBySlug(slug);

  if (!category) notFound();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-punch p-6">
        <p className="text-sm font-black uppercase text-black">Category</p>
        <h1 className="mt-2 text-4xl font-black uppercase leading-none text-black">{category.name}</h1>
        <p className="mt-3 max-w-2xl text-sm font-bold leading-6 text-black">{category.description}</p>
      </div>
      <ProductCatalog products={products} categories={categories} initialCategory={category.slug} />
    </div>
  );
}
