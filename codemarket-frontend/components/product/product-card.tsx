import Link from 'next/link';
import { Download } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonClassName } from '@/components/ui/button';
import type { Product } from '@/types/product';
import { AddToCartButton } from './add-to-cart-button';
import { PriceTag } from './price-tag';
import { ProductPreview } from './product-preview';
import { RatingStars } from './rating-stars';

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="neo-card-hover flex h-full flex-col p-4">
      <Link href={`/products/${product.slug}`}>
        <ProductPreview product={product} />
      </Link>

      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex flex-wrap gap-2">
          {product.technologies.slice(0, 3).map((tech) => (
            <Badge key={tech} className="bg-white">
              {tech}
            </Badge>
          ))}
        </div>

        <Link href={`/products/${product.slug}`} className="mt-3">
          <h3 className="line-clamp-2 text-xl font-black leading-tight text-black transition group-hover:text-brand-700">
            {product.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-3 text-sm font-semibold leading-6 text-muted">{product.shortDescription}</p>

        <div className="mt-4">
          <RatingStars rating={product.averageRating} reviewCount={product.reviewCount} compact />
        </div>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3">
            <PriceTag value={product.price} />
            <span className="inline-flex items-center gap-1 border-2 border-black bg-paper px-2 py-1 text-xs font-black text-black shadow-brutal-sm">
              <Download className="h-3.5 w-3.5" />
              {product.salesCount}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
            <Link href={`/products/${product.slug}`} className={buttonClassName('secondary')}>
              Detail
            </Link>
            <AddToCartButton productId={product.id} compact />
          </div>
        </div>
      </div>
    </article>
  );
}
