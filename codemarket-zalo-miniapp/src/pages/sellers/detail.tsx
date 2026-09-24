import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Icon,
  Page,
  Select,
  Text,
  useLocation,
  useNavigate,
  useParams,
} from "zmp-ui";
import { FallbackAvatar } from "@/components/fallback-avatar";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { ProductGrid, SearchBar } from "@/components/marketplace";
import type { ProductSort } from "@/services/marketplace";
import { ROUTES } from "@/constants/routes";
import { useSellerStorefront } from "./use-seller-storefront";

const sortOptions: Array<{ value: ProductSort; label: string }> = [
  { value: "latest", label: "Mới nhất" },
  { value: "best_selling", label: "Bán chạy" },
  { value: "highest_rating", label: "Đánh giá cao" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
];

function readSort(value: string | null): ProductSort {
  return sortOptions.some((option) => option.value === value)
    ? (value as ProductSort)
    : "latest";
}

const countFormatter = new Intl.NumberFormat("vi-VN");

function formatCount(value: number): string {
  return countFormatter.format(Number.isFinite(value) ? Math.max(0, value) : 0);
}

export default function SellerDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const params = useMemo(
    () => new URLSearchParams(location.search ?? window.location.search),
    [location.search],
  );
  const queryKey = params.toString();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [sort, setSort] = useState<ProductSort>(readSort(params.get("sort")));

  useEffect(() => {
    setSearch(params.get("q") ?? "");
    setSort(readSort(params.get("sort")));
  }, [queryKey]);
  const {
    hasNext,
    loadMore,
    loadSeller,
    productTotal,
    products,
    productsError,
    productsLoading,
    productsLoadingMore,
    retryProducts,
    seller,
    sellerError,
    sellerLoading,
  } = useSellerStorefront(slug, search, sort);

  const updateUrl = (next: { q?: string; sort?: ProductSort }) => {
    const nextParams = new URLSearchParams();
    if (next.q?.trim()) nextParams.set("q", next.q.trim());
    if (next.sort && next.sort !== "latest") nextParams.set("sort", next.sort);
    const suffix = nextParams.toString() ? `?${nextParams.toString()}` : "";
    navigate(`${ROUTES.sellerDetail(slug ?? "")}${suffix}`);
  };

  const cardClass =
    "rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";

  if (sellerLoading) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState label="Đang tải gian hàng..." />
      </Page>
    );
  }

  if (sellerError && !seller) {
    const notFound = sellerError === "Không tìm thấy gian hàng";
    return (
      <Page className="min-h-page w-full min-w-0">
        {notFound ? (
          <EmptyState
            title={sellerError}
            message="Gian hàng này không còn hiển thị công khai."
          />
        ) : (
          <ErrorState title="Không thể tải gian hàng" message={sellerError} onRetry={loadSeller} />
        )}
        {notFound ? (
          <Button
            className="mt-2"
            variant="secondary"
            fullWidth
            onClick={() => navigate(-1)}
          >
            Quay lại
          </Button>
        ) : null}
      </Page>
    );
  }

  if (!seller) return null;

  const displayedCount =
    productTotal ?? (!search.trim() ? seller.totalProducts : 0);

  return (
    <Page className="min-h-page w-full min-w-0">
      <Box className={`${cardClass} mb-4 text-center`}>
        <FallbackAvatar
          className="mx-auto mb-3"
          size={72}
          src={seller.avatarUrl}
          name={seller.shopName}
        />
        <Text.Title size="large" className="break-words">
          {seller.shopName}
        </Text.Title>
        <Text className="mt-1.5 flex min-w-0 flex-wrap items-center justify-center gap-1 text-xs leading-tight text-muted">
          <span aria-hidden="true">
            <Icon icon="zi-star-solid" size={14} />
          </span>
          {seller.averageRating == null
            ? "Chưa có"
            : seller.averageRating.toFixed(1)} ·{" "}
          {formatCount(seller.totalProducts)} sản phẩm ·{" "}
          {formatCount(seller.totalSales)} lượt bán
        </Text>
        {seller.bio ? (
          <Text className="mt-2.5 line-clamp-4 whitespace-pre-wrap break-words leading-relaxed text-ink-soft">
            {seller.bio}
          </Text>
        ) : null}
      </Box>

      <section aria-labelledby="seller-products-title">
        <div className="mb-3 flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <Text.Title id="seller-products-title" size="normal">
              Sản phẩm đang bán
            </Text.Title>
            <Text size="small" className="mt-0.5 block break-words text-muted">
              {formatCount(displayedCount)} sản phẩm công khai
            </Text>
          </div>
        </div>

        <Box className="mb-3.5 rounded-mini-md border border-line bg-surface p-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            onSubmit={() => updateUrl({ q: search, sort })}
          />
          <div className="flex min-w-0 items-center gap-2 border-t border-line pt-3">
            <Text
              size="small"
              className="inline-flex shrink-0 items-center gap-1"
            >
              <span aria-hidden="true">
                <Icon icon="zi-reorder-solid" size={16} />
              </span>
              Sắp xếp
            </Text>
            <Select
              className="min-w-0 flex-1"
              value={sort}
              onChange={(value) => {
                const next = String(value) as ProductSort;
                setSort(next);
                updateUrl({ q: search, sort: next });
              }}
            >
              {sortOptions.map((option) => (
                <Select.Option
                  key={option.value}
                  title={option.label}
                  value={option.value}
                >
                  {option.label}
                </Select.Option>
              ))}
            </Select>
          </div>
        </Box>

        {productsLoading ? (
          <LoadingState variant="grid" label="Đang tải sản phẩm..." />
        ) : productsError && !products.length ? (
          <ErrorState title="Không thể tải sản phẩm" message={productsError} onRetry={retryProducts} />
        ) : products.length ? (
          <>
            <ProductGrid products={products} showSeller={false} />
            {productsError ? (
              <Text
                role="alert"
                className="mt-2.5 block text-center text-sm text-danger"
              >
                {productsError}
              </Text>
            ) : null}
            {hasNext ? (
              <Button
                className="mt-3.5"
                fullWidth
                loading={productsLoadingMore}
                onClick={loadMore}
              >
                Xem thêm sản phẩm
              </Button>
            ) : null}
          </>
        ) : (
          <EmptyState
            title={
              search.trim()
                ? "Không tìm thấy sản phẩm phù hợp"
                : "Chưa có sản phẩm"
            }
            message={
              search.trim()
                ? "Thử tìm với từ khóa khác."
                : "Gian hàng này hiện chưa có sản phẩm đang bán."
            }
          />
        )}
      </section>
    </Page>
  );
}
