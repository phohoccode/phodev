import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate } from "zmp-ui";
import { env } from "@/config/env";
import { ROUTES } from "@/constants/routes";
import {
  CategoryChips,
  ProductGrid,
  SearchBar,
} from "@/components/marketplace";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import {
  getCategories,
  getProducts,
  type MarketplaceCategory,
  type MarketplaceProduct,
} from "@/services/marketplace";
import { getUserFacingErrorMessage } from "@/services/api/errors";

export default function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = () => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    Promise.all([
      getCategories(controller.signal),
      getProducts({ sort: "latest", limit: 6 }, controller.signal),
    ])
      .then(([nextCategories, page]) => {
        setCategories(nextCategories);
        setProducts(page.items);
      })
      .then(
        () => {
          if (!controller.signal.aborted) setLoading(false);
        },
        (reason: unknown) => {
          if (!controller.signal.aborted) {
            setError(
              getUserFacingErrorMessage(
                reason,
                "Không thể tải dữ liệu trang chủ. Vui lòng thử lại.",
              ),
            );
            setLoading(false);
          }
        },
      );
    return controller;
  };
  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, []);
  return (
    <Page className="min-h-page w-full min-w-0">
      <Box className="relative mb-3.5 overflow-hidden rounded-mini-lg border border-line bg-gradient-to-br from-[#e9f3ff] via-white to-white px-4.5 pb-4.5 pt-5 shadow-mini-soft">
        <span
          className="pointer-events-none absolute -bottom-16 -right-12 h-44 w-44 rounded-full border-[24px] border-brand/10"
          aria-hidden="true"
        />
        <div className="relative z-10 mb-4.5 flex min-w-0 flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <span className="inline-flex h-9.5 w-9.5 items-center justify-center rounded-xl bg-brand text-base font-bold text-white">
              P
            </span>
            <span className="ml-2 text-xs font-semibold tracking-wide">
              {env.appName}
            </span>
          </div>
          <span className="block text-xs font-semibold uppercase tracking-wide text-brand">
            Chợ sản phẩm số
          </span>
        </div>
        <Text className="relative z-10 mt-1.5 block max-w-mini-hero text-[28px] font-semibold leading-tight">
          Tìm đúng sản phẩm số cho công việc của bạn.
        </Text>
        <Text className="relative z-10 mb-4.5 mt-2.5 block max-w-xs leading-relaxed text-ink-soft">
          Khám phá template, công cụ và tài nguyên được chọn lọc cho người làm
          sản phẩm.
        </Text>
        <SearchBar
          value={search}
          onChange={setSearch}
          onSubmit={() =>
            navigate(
              `${ROUTES.products}${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`,
            )
          }
        />
      </Box>
      {loading ? (
        <LoadingState variant="grid" label="Đang tải sản phẩm..." />
      ) : error ? (
        <ErrorState title="Không thể tải trang chủ" message={error} onRetry={load} />
      ) : (
        <>
          <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft">
            <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-44">
                <span className="block break-words text-lg font-semibold leading-tight">
                  Danh mục
                </span>
                <span className="mt-0.5 block break-words text-sm leading-tight text-muted">
                  Bắt đầu từ điều bạn đang tìm
                </span>
              </div>
            </div>
            <CategoryChips
              categories={categories.slice(0, 8)}
              onSelect={(slug) =>
                navigate(
                  `${ROUTES.products}${slug ? `?category=${encodeURIComponent(slug)}` : ""}`,
                )
              }
            />
          </Box>
          <Box className="mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft">
            <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-44">
                <span className="block break-words text-lg font-semibold leading-tight">
                  Mới lên kệ
                </span>
                <span className="mt-0.5 block break-words text-sm leading-tight text-muted">
                  Những sản phẩm mới nhất
                </span>
              </div>
              <Button
                size="small"
                variant="tertiary"
                suffixIcon={<Icon icon="zi-chevron-right" size={18} />}
                onClick={() => navigate(ROUTES.products)}
              >
                Xem tất cả
              </Button>
            </div>
            {products.length ? (
              <ProductGrid products={products} />
            ) : (
              <EmptyState
                title="Chưa có sản phẩm"
                message="Hãy quay lại sau nhé."
              />
            )}
          </Box>
        </>
      )}
    </Page>
  );
}
