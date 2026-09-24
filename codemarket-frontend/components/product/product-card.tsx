import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { ExpandableText } from "@/components/ui/expandable-text";
import type { Product } from "@/types/product";
import { AddToCartButton } from "./add-to-cart-button";
import { PriceTag } from "./price-tag";
import { ProductPreview } from "./product-preview";
import { RatingStars } from "./rating-stars";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="neo-card-hover flex h-full min-w-0 flex-col p-4">
      <Link href={`/products/${product.slug}`}>
        <ProductPreview product={product} />
      </Link>

      <div className="mt-4 flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap gap-2">
          {product.technologies.slice(0, 3).map((tech) => (
            <Badge key={tech} className="max-w-full bg-white">
              {tech}
            </Badge>
          ))}
        </div>

        <Link href={`/products/${product.slug}`} className="mt-3 min-w-0">
          <h3 className="line-clamp-2 break-words text-lg font-black leading-tight text-black transition group-hover:text-brand-700 sm:text-xl">
            {product.title}
          </h3>
        </Link>

        <div className="mt-2">
          <ExpandableText
            text={product.shortDescription ?? product.description ?? ""}
            maxLines={3}
            className="text-sm font-semibold leading-6 text-muted"
          />
        </div>

        <div className="mt-4">
          <RatingStars
            rating={product.averageRating}
            reviewCount={product.reviewCount}
            compact
          />
        </div>

        <div className="mt-auto pt-5">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <PriceTag value={product.price} />
            <span className="inline-flex shrink-0 items-center gap-1 border-2 border-black bg-paper px-2 py-1 text-xs font-black text-black shadow-brutal-sm">
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              {product.salesCount}
            </span>
          </div>
          <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Link
              href={`/products/${product.slug}`}
              className={buttonClassName("secondary")}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xem chi tiết
            </Link>
            <AddToCartButton productId={product.id} compact />
          </div>
        </div>
      </div>
    </article>
  );
}
