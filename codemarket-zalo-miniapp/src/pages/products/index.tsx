import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  Icon,
  Page,
  Select,
  Text,
  useLocation,
  useNavigate,
} from "zmp-ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import {
  CategoryChips,
  ProductGrid,
  SearchBar,
} from "@/components/marketplace";
import {
  getCategories,
  getProducts,
  type MarketplaceCategory,
  type MarketplaceProduct,
  type ProductSort,
} from "@/services/marketplace";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

const sortOptions: Array<{ value: ProductSort; label: string }> = [
  { value: "latest", label: "Mới nhất" },
  { value: "best_selling", label: "Bán chạy" },
  { value: "highest_rating", label: "Đánh giá cao" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
];

export default function ProductsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useMemo(
    () => new URLSearchParams(location.search ?? window.location.search),
    [location.search],
  );
  const queryKey = params.toString();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState(params.get("category") ?? undefined);
  const [sort, setSort] = useState<ProductSort>(
    (params.get("sort") as ProductSort) || "latest",
  );
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [categoriesError, setCategoriesError] = useState<string>();
  const [categoryRetryKey, setCategoryRetryKey] = useState(0);
  const queryVersionRef = useRef(0);
  const loadMoreControllerRef = useRef<AbortController>();
  useEffect(() => {
    setSearch(params.get("q") ?? "");
    setCategory(params.get("category") ?? undefined);
    setSort((params.get("sort") as ProductSort) || "latest");
  }, [queryKey]);
  useEffect(() => {
    const controller = new AbortController();
    getCategories(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setCategories(value);
          setCategoriesError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setCategoriesError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải danh mục. Vui lòng thử lại.",
            ),
          );
        }
      });
    return () => controller.abort();
  }, [categoryRetryKey]);
  useEffect(() => {
    const requestVersion = ++queryVersionRef.current;
    loadMoreControllerRef.current?.abort();
    loadMoreControllerRef.current = undefined;
    setLoadingMore(false);
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => {
      setLoading(true);
      setError(undefined);
      setPage(1);
      setProducts([]);
      getProducts(
        { q: search.trim() || undefined, category, sort, page: 1, limit: 12 },
        controller.signal,
      ).then(
        (result) => {
          if (
            controller.signal.aborted ||
            requestVersion !== queryVersionRef.current
          )
            return;
          setProducts(result.items);
          setHasNext(result.hasNext);
          setLoading(false);
        },
        (reason: unknown) => {
          if (!controller.signal.aborted) {
            setError(
              getUserFacingErrorMessage(
                reason,
                "Không thể tải sản phẩm. Vui lòng thử lại.",
              ),
            );
            setLoading(false);
          }
        },
      );
    }, 350);
    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
    };
  }, [search, category, sort]);
  const updateUrl = (next: {
    q?: string;
    category?: string;
    sort?: ProductSort;
  }) => {
    const nextParams = new URLSearchParams();
    if (next.q?.trim()) nextParams.set("q", next.q.trim());
    if (next.category) nextParams.set("category", next.category);
    if (next.sort && next.sort !== "latest") nextParams.set("sort", next.sort);
    const suffix = nextParams.toString() ? `?${nextParams.toString()}` : "";
    navigate(`${ROUTES.products}${suffix}`);
  };
  const loadMore = () => {
    if (loadingMore || !hasNext) return;
    const requestVersion = queryVersionRef.current;
    const controller = new AbortController();
    loadMoreControllerRef.current?.abort();
    loadMoreControllerRef.current = controller;
    setLoadingMore(true);
    getProducts(
      {
        q: search.trim() || undefined,
        category,
        sort,
        page: page + 1,
        limit: 12,
      },
      controller.signal,
    )
      .then(
        (result) => {
          if (
            controller.signal.aborted ||
            requestVersion !== queryVersionRef.current
          )
            return;
          setProducts((current) => {
            const ids = new Set(current.map((item) => item.id));
            return [
              ...current,
              ...result.items.filter((item) => !ids.has(item.id)),
            ];
          });
          setPage(result.page);
          setHasNext(result.hasNext);
          setLoadingMore(false);
        },
        (reason: unknown) => {
          if (
            controller.signal.aborted ||
            requestVersion !== queryVersionRef.current
          )
            return;
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải thêm sản phẩm. Vui lòng thử lại.",
            ),
          );
          setLoadingMore(false);
        },
      )
      .finally(() => {
        if (loadMoreControllerRef.current === controller) {
          loadMoreControllerRef.current = undefined;
          setLoadingMore(false);
        }
      });
  };
  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-4.5 mt-1">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
          PHODEV.STORE
        </span>
        <Text className="block text-3xl font-semibold leading-tight">
          Tìm tài nguyên số phù hợp.
        </Text>
        <Text className="mt-1.5 block leading-relaxed text-ink-soft">
          Lọc nhanh theo danh mục hoặc cách bạn muốn sắp xếp.
        </Text>
      </div>
      <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft">
        <SearchBar
          value={search}
          onChange={(value) => {
            setSearch(value);
            updateUrl({ q: value, category, sort });
          }}
          onSubmit={() => updateUrl({ q: search, category, sort })}
        />
        {categoriesError ? (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-mini-md border border-danger/20 bg-danger-soft p-3"
            role="alert"
          >
            <Text
              size="small"
              className="min-w-0 flex-1 break-words text-danger"
            >
              {categoriesError}
            </Text>
            <Button
              size="small"
              variant="tertiary"
              prefixIcon={<Icon icon="zi-retry" size={18} />}
              onClick={() => setCategoryRetryKey((value) => value + 1)}
            >
              Thử lại
            </Button>
          </div>
        ) : (
          <CategoryChips
            categories={categories}
            selected={category}
            onSelect={(value) => {
              setCategory(value);
              updateUrl({ q: search, category: value, sort });
            }}
          />
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <Text size="small" className="min-w-0 flex-1 basis-32 break-words">
            {products.length
              ? `${products.length} sản phẩm hiển thị`
              : "Khám phá theo nhu cầu"}
          </Text>
          <div className="mt-2 flex min-w-0 flex-1 basis-40 items-center justify-end gap-2">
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
              className="min-w-0 max-w-40 flex-1"
              value={sort}
              onChange={(value) => {
                const next = String(value) as ProductSort;
                setSort(next);
                updateUrl({ q: search, category, sort: next });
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
        </div>
      </Box>
      {loading ? (
        <LoadingState variant="grid" />
      ) : error ? (
        <ErrorState
          title="Không thể tải sản phẩm"
          message={error}
          onRetry={() => updateUrl({ q: search, category, sort })}
        />
      ) : products.length ? (
        <>
          <ProductGrid products={products} />
          {hasNext ? (
            <Button
              className="mt-3.5"
              fullWidth
              loading={loadingMore}
              onClick={loadMore}
            >
              Tải thêm sản phẩm
            </Button>
          ) : (
            <Text className="m-4 block text-center text-muted" size="small">
              Bạn đã xem hết sản phẩm.
            </Text>
          )}
        </>
      ) : (
        <EmptyState
          title={
            search || category
              ? "Không tìm thấy sản phẩm phù hợp"
              : "Chưa có sản phẩm"
          }
          message="Thử thay đổi từ khóa hoặc danh mục."
        />
      )}
    </Page>
  );
}
