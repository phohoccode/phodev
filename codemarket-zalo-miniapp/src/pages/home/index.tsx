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
  return <Page className="mini-page"><Box className="hero-card"><div className="hero-card__brand"><div><span className="hero-card__brand-mark">P</span><span className="hero-card__brand-name">{env.appName}</span></div><span className="hero-card__kicker">Digital marketplace</span></div><Text className="hero-card__title">Tìm đúng sản phẩm số cho công việc của bạn.</Text><Text className="hero-card__copy">Khám phá template, công cụ và tài nguyên được chọn lọc cho người làm sản phẩm.</Text><SearchBar value={search} onChange={setSearch} onSubmit={() => navigate(`${ROUTES.products}${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`)} /></Box>{loading ? <LoadingState variant="grid" label="Đang tải sản phẩm..." /> : error ? <ErrorState message={error} onRetry={load} /> : <><Box className="section-card"><div className="section-heading"><div><span className="section-heading__title">Danh mục</span><span className="section-heading__copy">Bắt đầu từ điều bạn đang tìm</span></div></div><CategoryChips categories={categories.slice(0, 8)} onSelect={(slug) => navigate(`${ROUTES.products}${slug ? `?category=${encodeURIComponent(slug)}` : ""}`)} /></Box><Box className="section-card"><div className="market-section-heading"><div><span className="section-heading__title">Mới lên kệ</span><span className="section-heading__copy">Những sản phẩm mới nhất</span></div><Button size="small" variant="tertiary" onClick={() => navigate(ROUTES.products)}>Xem tất cả</Button></div>{products.length ? <ProductGrid products={products} /> : <EmptyState title="Chưa có sản phẩm" message="Hãy quay lại sau nhé." />}</Box></>}</Page>;
}
