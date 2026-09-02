import { Box, Icon, Text, useNavigate } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import { formatCurrency } from "@/utils/format";
import type { MarketplaceProduct } from "@/services/marketplace";
import { ProductImage } from "./product-image";

export function ProductCard({
  product,
  showSeller = true,
}: {
  product: MarketplaceProduct;
  showSeller?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="block w-full min-w-0 overflow-hidden rounded-mini-md border border-line bg-surface text-left text-ink shadow-mini-card transition-transform active:scale-[0.985] active:shadow-mini-row"
      onClick={() => navigate(ROUTES.productDetail(product.slug))}
    >
      <div className="aspect-product overflow-hidden bg-surface-muted">
        <ProductImage
          className="h-full w-full object-cover"
          src={product.image}
          alt={product.title}
        />
      </div>
      <Box className="min-w-0 px-2.5 pb-3 pt-2.5">
        <Text.Title
          size="small"
          className="line-clamp-2 min-h-[2.7em] overflow-hidden leading-tight"
        >
          {product.title}
        </Text.Title>
        {showSeller ? (
          <Text
            size="small"
            className="mt-1.5 block truncate text-xs leading-tight text-muted"
          >
            {product.seller?.shopName ?? "PHODEV.STORE"}
          </Text>
        ) : null}
        <Text className="mt-2 block max-w-full truncate text-base font-semibold leading-tight tabular-nums text-brand-strong">
          {formatCurrency(product.price)}
        </Text>
        <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted">
          <span aria-hidden="true">
            <Icon icon="zi-star-solid" size={14} />
          </span>{" "}
          {product.averageRating.toFixed(1)} <span aria-hidden="true">·</span>{" "}
          {product.reviewCount} đánh giá
        </span>
      </Box>
    </button>
  );
}

export function ProductGrid({
  products,
  showSeller = true,
}: {
  products: MarketplaceProduct[];
  showSeller?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          showSeller={showSeller}
        />
      ))}
    </div>
  );
}
