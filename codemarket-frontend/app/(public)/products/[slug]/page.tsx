import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink, ShieldCheck } from 'lucide-react';
import { ProductDetailActions } from '@/components/product/product-detail-actions';
import { ProductCard } from '@/components/product/product-card';
import { PriceTag } from '@/components/product/price-tag';
import { ProductPreview } from '@/components/product/product-preview';
import { RatingStars } from '@/components/product/rating-stars';
import { Badge } from '@/components/ui/badge';
import { buttonClassName } from '@/components/ui/button';
import { findProductBySlug, products } from '@/lib/mock-data';

type ProductDetailPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = findProductBySlug(slug);

  return {
    title: product?.title ?? 'Product',
    description: product?.shortDescription,
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = findProductBySlug(slug);

  if (!product) notFound();

  const relatedProducts = products
    .filter((item) => item.category.slug === product.category.slug && item.id !== product.id)
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/products" className="inline-flex items-center gap-2 font-black uppercase underline decoration-4 underline-offset-4">
        <ArrowLeft className="h-4 w-4" />
        Products
      </Link>

      <section className="mt-6 grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="min-w-0">
          <div className="neo-card bg-white p-4">
            <ProductPreview product={product} />
          </div>

          <div className="neo-panel mt-6 p-6">
            <div className="flex flex-wrap gap-2">
              {product.technologies.map((tech) => (
                <Badge key={tech} className="bg-white">
                  {tech}
                </Badge>
              ))}
            </div>
            <h1 className="mt-5 text-4xl font-black uppercase leading-none text-black">{product.title}</h1>
            <p className="mt-5 text-base font-semibold leading-8 text-muted">{product.description}</p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                ['Sales', product.salesCount],
                ['Rating', product.averageRating.toFixed(1)],
                ['Reviews', product.reviewCount],
              ].map(([label, value], index) => (
                <div key={label} className={index === 1 ? 'border-2 border-black bg-cyber p-4 shadow-brutal-sm' : 'border-2 border-black bg-white p-4 shadow-brutal-sm'}>
                  <p className="text-xs font-black uppercase text-muted">{label}</p>
                  <p className="mt-1 text-2xl font-black text-black">{value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="neo-panel mt-6 p-6">
            <h2 className="text-2xl font-black uppercase text-black">Reviews</h2>
            <div className="mt-4 grid gap-4">
              {['Clean code and easy setup.', 'UI matches demo and mobile works well.', 'Docs are clear enough for MVP.'].map(
                (review, index) => (
                  <div key={review} className="border-2 border-black bg-white p-4 shadow-brutal-sm">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-black uppercase text-black">Buyer #{index + 1}</p>
                      <RatingStars rating={index === 2 ? 4 : 5} compact />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-muted">{review}</p>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>

        <aside className="h-fit neo-card bg-white p-6 lg:sticky lg:top-24">
          <Badge>{product.category.name}</Badge>
          <div className="mt-5">
            <PriceTag value={product.price} />
          </div>
          <div className="mt-4">
            <RatingStars rating={product.averageRating} reviewCount={product.reviewCount} />
          </div>

          <div className="mt-6">
            <ProductDetailActions productId={product.id} />
          </div>

          {product.demoUrl ? (
            <Link href={product.demoUrl} target="_blank" className={buttonClassName('secondary', 'mt-3 w-full')}>
              Demo
              <ExternalLink className="h-4 w-4" />
            </Link>
          ) : null}

          <div className="mt-6 border-2 border-black bg-acid p-4 shadow-brutal-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-black" />
              <div>
                <p className="font-black uppercase text-black">Protected download</p>
                <p className="mt-1 text-sm font-semibold leading-6 text-black">
                  Source files are streamed through backend APIs after paid-order checks.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t-2 border-black pt-5">
            <p className="text-xs font-black uppercase text-muted">Seller</p>
            <p className="mt-1 text-xl font-black text-black">{product.seller.shopName}</p>
            <p className="mt-1 text-sm font-semibold text-muted">
              {product.seller.productCount} products · {product.seller.rating.toFixed(1)}/5
            </p>
          </div>
        </aside>
      </section>

      {relatedProducts.length > 0 ? (
        <section className="mt-12">
          <h2 className="mb-5 text-3xl font-black uppercase text-black">Related products</h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
