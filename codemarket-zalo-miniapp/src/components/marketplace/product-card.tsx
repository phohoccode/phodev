import { Box, Icon, Text, useNavigate } from "zmp-ui";
import { ROUTES } from "@/constants/routes";
import { formatCurrency } from "@/utils/format";
import type { MarketplaceProduct } from "@/services/marketplace";
import { ProductImage } from "./product-image";

export function ProductCard({ product }: { product: MarketplaceProduct }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="market-product-card" onClick={() => navigate(ROUTES.productDetail(product.slug))}>
      <div className="market-product-card__image-wrap">
        <ProductImage className="market-product-card__image" src={product.image} alt={product.title} />
      </div>
      <Box className="market-product-card__body">
        <Text.Title size="small" className="market-product-card__title">{product.title}</Text.Title>
        <Text size="small" className="market-product-card__seller">{product.seller?.shopName ?? "PHODEV.STORE"}</Text>
        <Text className="market-product-card__price">{formatCurrency(product.price)}</Text>
        <span className="market-product-card__meta"><Icon icon="zi-star" /> {product.averageRating.toFixed(1)} <span aria-hidden="true">·</span> {product.reviewCount} đánh giá</span>
      </Box>
    </button>
  );
}

export function ProductGrid({ products }: { products: MarketplaceProduct[] }) {
  return <div className="market-product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}
