"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Dialog } from "@/components/ui/dialog";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { mediaUrl } from "@/lib/constants";
import {
  cleanSearchQuery,
  isQuickSearchRouteVisible,
  matchQuickSearchRoutes,
  quickSearchRoutes,
  type QuickSearchRoute,
} from "@/lib/quick-search-routes";
import { productsApi } from "@/lib/products";
import { formatCurrency } from "@/lib/utils";
import type { ProductSearchResult } from "@/types/product";

const MIN_PRODUCT_QUERY_LENGTH = 2;
const PRODUCT_RESULT_LIMIT = 6;
const QUICK_ROUTE_LIMIT = 8;

type ProductSearchState =
  | { status: "idle" | "debouncing" | "loading"; items: ProductSearchResult[] }
  | { status: "success"; items: ProductSearchResult[] }
  | { status: "error"; items: ProductSearchResult[]; message: string };

type SearchItem =
  | { type: "route"; route: QuickSearchRoute }
  | { type: "product"; product: ProductSearchResult };

export function QuickSearchDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [retryNonce, setRetryNonce] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [productSearch, setProductSearch] = useState<ProductSearchState>({
    status: "idle",
    items: [],
  });

  const availableRoutes = useMemo(
    () =>
      quickSearchRoutes.filter((route) =>
        isQuickSearchRouteVisible(route, user, authLoading),
      ),
    [authLoading, user],
  );
  const matchedRoutes = useMemo(
    () => matchQuickSearchRoutes(availableRoutes, query, QUICK_ROUTE_LIMIT),
    [availableRoutes, query],
  );
  const cleanedQuery = cleanSearchQuery(query);
  const searchItems = useMemo<SearchItem[]>(
    () => [
      ...matchedRoutes.map((route) => ({ type: "route" as const, route })),
      ...productSearch.items.map((product) => ({
        type: "product" as const,
        product,
      })),
    ],
    [matchedRoutes, productSearch.items],
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      setRetryNonce(0);
      setSelectedIndex(0);
      setProductSearch({ status: "idle", items: [] });
      return;
    }

    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [cleanedQuery]);

  useEffect(() => {
    if (!open) return;

    if (cleanedQuery.length < MIN_PRODUCT_QUERY_LENGTH) {
      setProductSearch({ status: "idle", items: [] });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setProductSearch({ status: "debouncing", items: [] });
    const timer = window.setTimeout(async () => {
      if (!active) return;
      setProductSearch({ status: "loading", items: [] });
      try {
        const result = await productsApi.quickSearch(
          cleanedQuery,
          PRODUCT_RESULT_LIMIT,
          controller.signal,
        );
        if (!active || controller.signal.aborted) return;
        setProductSearch({ status: "success", items: result.items });
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        if (error instanceof Error && error.name === "AbortError") return;
        setProductSearch({
          status: "error",
          items: [],
          message: "Không thể tìm sản phẩm lúc này.",
        });
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cleanedQuery, open, retryNonce]);

  function navigateTo(href: string) {
    onClose();
    router.push(href);
  }

  function activateItem(item: SearchItem) {
    navigateTo(
      item.type === "route"
        ? item.route.href
        : `/products/${encodeURIComponent(item.product.slug)}`,
    );
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (searchItems.length) {
        setSelectedIndex((current) => (current + 1) % searchItems.length);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (searchItems.length) {
        setSelectedIndex(
          (current) => (current - 1 + searchItems.length) % searchItems.length,
        );
      }
      return;
    }
    if (event.key === "Enter" && searchItems[selectedIndex]) {
      event.preventDefault();
      activateItem(searchItems[selectedIndex]);
    }
  }

  const showProductSearch = cleanedQuery.length >= MIN_PRODUCT_QUERY_LENGTH;

  return (
    <Dialog
      open={open}
      title="Tìm kiếm"
      size="4xl"
      onClose={onClose}
      closeOnBackdrop
      closeOnEscape
      lockBodyScroll
      hideFooter
      bodyClassName="!py-0"
    >
      <div className="grid gap-5 pb-1">
        <div className="relative mt-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2"
          />
          <Input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Tìm sản phẩm, trang hoặc chức năng..."
            aria-label="Tìm kiếm sản phẩm, trang hoặc chức năng"
            aria-controls="quick-search-results"
            className="h-14 pl-10 pr-12 text-base focus:!ring-0"
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center border-2 border-black bg-paper shadow-brutal-sm transition hover:bg-punch focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Xóa nội dung tìm kiếm"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div
          id="quick-search-results"
          className="grid max-h-[min(62vh,34rem)] gap-5 overflow-y-auto pr-1"
          role="listbox"
          aria-label="Kết quả tìm kiếm"
          aria-busy={productSearch.status === "loading"}
        >
          <section aria-labelledby="quick-search-routes-heading">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3
                id="quick-search-routes-heading"
                className="text-sm font-black uppercase tracking-wide text-muted"
              >
                Lối tắt
              </h3>
              {searchItems.length > 0 ? (
                <p className="hidden items-center gap-1 text-xs font-bold text-muted sm:flex">
                  <ArrowUp aria-hidden="true" className="h-3 w-3" />
                  <ArrowDown aria-hidden="true" className="h-3 w-3" />
                  <span>chọn</span>
                  <span className="mx-1">·</span>
                  <span>Enter mở</span>
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              {matchedRoutes.map((route, index) => (
                <QuickRouteItem
                  key={route.id}
                  route={route}
                  active={selectedIndex === index}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => activateItem({ type: "route", route })}
                />
              ))}
              {!matchedRoutes.length ? (
                <p className="border-2 border-dashed border-black/30 px-3 py-3 text-sm font-semibold text-muted">
                  Không có lối tắt phù hợp với từ khóa này.
                </p>
              ) : null}
            </div>
          </section>

          {showProductSearch ? (
            <section aria-labelledby="quick-search-products-heading">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3
                  id="quick-search-products-heading"
                  className="text-sm font-black uppercase tracking-wide text-muted"
                >
                  Sản phẩm
                </h3>
                {productSearch.status === "loading" ||
                productSearch.status === "debouncing" ? (
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-muted">
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Đang tìm...
                  </span>
                ) : null}
              </div>

              {productSearch.status === "debouncing" ||
              productSearch.status === "loading" ? (
                <ProductSearchSkeleton />
              ) : null}

              {productSearch.status === "error" ? (
                <div className="flex flex-col gap-3 border-2 border-black bg-punch/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-start gap-2 text-sm font-bold">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0"
                    />
                    {productSearch.message}
                  </p>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 border-2 border-black bg-white px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
                    onClick={() => setRetryNonce((current) => current + 1)}
                  >
                    <RefreshCw aria-hidden="true" className="h-4 w-4" />
                    Thử lại
                  </button>
                </div>
              ) : null}

              {productSearch.status === "success" &&
              productSearch.items.length === 0 ? (
                <p className="border-2 border-dashed border-black/30 px-3 py-3 text-sm font-semibold text-muted">
                  Không tìm thấy sản phẩm phù hợp.
                </p>
              ) : null}

              {productSearch.status === "success" &&
              productSearch.items.length > 0 ? (
                <div className="grid gap-2">
                  {productSearch.items.map((product, index) => (
                    <ProductSearchItem
                      key={product.id}
                      product={product}
                      active={selectedIndex === matchedRoutes.length + index}
                      onMouseEnter={() =>
                        setSelectedIndex(matchedRoutes.length + index)
                      }
                      onClick={() => activateItem({ type: "product", product })}
                    />
                  ))}
                </div>
              ) : null}

              {productSearch.status === "success" &&
              productSearch.items.length > 0 ? (
                <button
                  type="button"
                  className="mt-3 inline-flex min-w-0 items-center gap-1 text-left text-sm font-black text-black underline decoration-2 underline-offset-4 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
                  onClick={() =>
                    navigateTo(
                      `/products?q=${encodeURIComponent(cleanedQuery)}`,
                    )
                  }
                >
                  <span className="min-w-0 break-words">
                    Xem tất cả kết quả cho “{cleanedQuery}”
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  />
                </button>
              ) : null}
            </section>
          ) : (
            <p className="border-t-2 border-black/10 pt-4 text-sm font-semibold text-muted">
              Nhập ít nhất 2 ký tự để tìm sản phẩm. Các lối tắt luôn có sẵn ngay
              cả khi chưa nhập từ khóa.
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function QuickRouteItem({
  route,
  active,
  onMouseEnter,
  onClick,
}: {
  route: QuickSearchRoute;
  active: boolean;
  onMouseEnter: () => void;
  onClick: () => void;
}) {
  const Icon = route.icon;
  return (
    <SearchResultButton
      active={active}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      aria-label={`${route.label}: ${route.description}`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-black">{route.label}</span>
        <span className="mt-0.5 block break-words text-xs font-semibold text-muted">
          {route.description}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
    </SearchResultButton>
  );
}

function ProductSearchItem({
  product,
  active,
  onMouseEnter,
  onClick,
}: {
  product: ProductSearchResult;
  active: boolean;
  onMouseEnter: () => void;
  onClick: () => void;
}) {
  return (
    <SearchResultButton
      active={active}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      aria-label={`Mở sản phẩm ${product.title}`}
    >
      <span className="h-14 w-20 shrink-0 overflow-hidden border-2 border-black bg-paper">
        <ImageWithLoading
          src={mediaUrl(product.image)}
          alt=""
          wrapperClassName="h-full w-full"
          className="h-full w-full object-cover"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-black">{product.title}</span>
        <span className="mt-0.5 block break-words text-xs font-semibold text-muted">
          {product.category?.name ??
            product.seller?.shopName ??
            "Sản phẩm CodeMarket"}
        </span>
      </span>
      <span className="shrink-0 text-right text-sm font-black tabular-nums">
        {formatCurrency(product.price)}
      </span>
    </SearchResultButton>
  );
}

function SearchResultButton({
  active,
  children,
  onMouseEnter,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={`flex min-w-0 items-center gap-3 border-2 border-black px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid ${
        active
          ? "bg-acid shadow-brutal-sm"
          : "bg-white hover:bg-paper hover:shadow-brutal-sm"
      }`}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  );
}

function ProductSearchSkeleton() {
  return (
    <div className="grid gap-2" aria-label="Đang tải kết quả sản phẩm">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex items-center gap-3 border-2 border-black/20 p-3"
        >
          <span className="h-14 w-20 shrink-0 animate-pulse bg-zinc-200" />
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="h-4 w-3/4 animate-pulse bg-zinc-200" />
            <span className="h-3 w-1/2 animate-pulse bg-zinc-200" />
          </span>
          <span className="h-4 w-20 animate-pulse bg-zinc-200" />
        </div>
      ))}
    </div>
  );
}
