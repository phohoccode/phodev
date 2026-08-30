import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate } from "zmp-ui";
import { env } from "@/config/env";
import { ROUTES } from "@/constants/routes";
import { CategoryChips, ProductGrid, SearchBar } from "@/components/marketplace";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { getCategories, getProducts, type MarketplaceCategory, type MarketplaceProduct } from "@/services/marketplace";
import { userFacingErrorMessage } from "@/services/api/errors";

export default function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = () => {
    const controller = new AbortController(); setLoading(true); setError(undefined);
    Promise.all([getCategories(controller.signal), getProducts({ sort: "latest", limit: 6 }, controller.signal)])
      .then(([nextCategories, page]) => { setCategories(nextCategories); setProducts(page.items); })
      .then(() => { if (!controller.signal.aborted) setLoading(false); }, (reason: unknown) => { if (!controller.signal.aborted) { setError(userFacingErrorMessage(reason)); setLoading(false); } });
    return controller;
  };
  useEffect(() => { const controller = load(); return () => controller.abort(); }, []);
  return <Page className="mini-page"><Box className="hero-card"><Text.Title size="xLarge">{env.appName}</Text.Title><Text className="hero-card__copy">Khám phá sản phẩm số chất lượng cho công việc và học tập.</Text><SearchBar value={search} onChange={setSearch} onSubmit={() => navigate(`${ROUTES.products}${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`)} /></Box>{loading ? <LoadingState label="Đang tải sản phẩm..." /> : error ? <ErrorState message={error} onRetry={load} /> : <><Box className="section-card"><Text.Title size="normal">Danh mục</Text.Title><CategoryChips categories={categories.slice(0, 8)} onSelect={(slug) => navigate(`${ROUTES.products}${slug ? `?category=${encodeURIComponent(slug)}` : ""}`)} /></Box><Box className="section-card"><div className="market-section-heading"><Text.Title size="normal">Sản phẩm mới</Text.Title><Button size="small" variant="tertiary" onClick={() => navigate(ROUTES.products)}>Xem tất cả</Button></div>{products.length ? <ProductGrid products={products} /> : <EmptyState title="Chưa có sản phẩm" message="Hãy quay lại sau nhé." />}</Box></>}</Page>;
}
