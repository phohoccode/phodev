import { Box, Text, useNavigate } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import { formatCurrency } from "@/utils/format";
import type { MarketplaceProduct } from "@/services/marketplace";

export function ProductCard({ product }: { product: MarketplaceProduct }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="market-product-card" onClick={() => navigate(ROUTES.productDetail(product.slug))}>
      <div className="market-product-card__image-wrap">
        <img className="market-product-card__image" src={product.image ?? "/placeholder-product.png"} alt={product.title} loading="lazy" />
      </div>
      <Box className="market-product-card__body">
        <Text.Title size="small" className="market-product-card__title">{product.title}</Text.Title>
        <Text className="market-product-card__price">{formatCurrency(product.price)}</Text>
        <Text size="small" className="market-product-card__meta">★ {product.averageRating.toFixed(1)} · {product.reviewCount} đánh giá</Text>
      </Box>
    </button>
  );
}

export function ProductGrid({ products }: { products: MarketplaceProduct[] }) {
  return <div className="market-product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}
