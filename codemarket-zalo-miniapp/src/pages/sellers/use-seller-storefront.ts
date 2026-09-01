import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSeller,
  getSellerProducts,
  type MarketplaceProduct,
  type MarketplaceSellerProfile,
  type ProductSort,
} from "@/services/marketplace";
import { ApiError, getUserFacingErrorMessage } from "@/services/api/errors";

export const SELLER_PAGE_SIZE = 12;

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function productErrorMessage(error: unknown): string {
  return getUserFacingErrorMessage(
    error,
    "Không thể tải sản phẩm trong gian hàng. Vui lòng thử lại.",
  );
}

export function useSellerStorefront(
  slug: string | undefined,
  search: string,
  sort: ProductSort,
) {
  const [seller, setSeller] = useState<MarketplaceSellerProfile>();
  const [sellerLoading, setSellerLoading] = useState(true);
  const [sellerError, setSellerError] = useState<string>();
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [productTotal, setProductTotal] = useState<number>();
  const [productPage, setProductPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsLoadingMore, setProductsLoadingMore] = useState(false);
  const [productsError, setProductsError] = useState<string>();
  const [productsRetry, setProductsRetry] = useState(0);
  const productsRequestId = useRef(0);
  const loadMoreController = useRef<AbortController>();

  const loadSeller = useCallback(() => {
    if (!slug) {
      setSellerLoading(false);
      setSellerError("Không tìm thấy gian hàng");
      return undefined;
    }
    const controller = new AbortController();
    setSellerLoading(true);
    setSellerError(undefined);
    setSeller(undefined);
    getSeller(slug, controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setSeller(value);
        setSellerLoading(false);
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        setSeller(undefined);
        setSellerError(
          isNotFound(reason)
            ? "Không tìm thấy gian hàng"
            : getUserFacingErrorMessage(
                reason,
                "Không thể tải gian hàng. Vui lòng thử lại.",
              ),
        );
        setSellerLoading(false);
      },
    );
    return controller;
  }, [slug]);

  useEffect(() => {
    const controller = loadSeller();
    return () => controller?.abort();
  }, [loadSeller]);

  useEffect(() => {
    const requestId = productsRequestId.current + 1;
    productsRequestId.current = requestId;
    loadMoreController.current?.abort();
    loadMoreController.current = undefined;
    const controller = new AbortController();
    setProductsLoading(true);
    setProductsLoadingMore(false);
    setProductsError(undefined);
    setProducts([]);
    setProductPage(1);
    setProductTotal(undefined);
    setHasNext(false);

    if (!slug || !seller || seller.slug !== slug) {
      setProductsLoading(false);
      return () => controller.abort();
    }

    const timer = globalThis.setTimeout(() => {
      getSellerProducts(
        slug,
        {
          search: search.trim() || undefined,
          sortBy: sort,
          page: 1,
          limit: SELLER_PAGE_SIZE,
        },
        controller.signal,
      ).then(
        (result) => {
          if (
            controller.signal.aborted ||
            requestId !== productsRequestId.current
          )
            return;
          setProducts(result.items);
          setProductTotal(result.total);
          setProductPage(result.page);
          setHasNext(result.hasNext);
          setProductsLoading(false);
        },
        (reason: unknown) => {
          if (
            controller.signal.aborted ||
            requestId !== productsRequestId.current
          )
            return;
          setProductsError(productErrorMessage(reason));
          setProductsLoading(false);
        },
      );
    }, 350);

    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
      loadMoreController.current?.abort();
    };
  }, [productsRetry, search, seller, sort, slug]);

  const retryProducts = useCallback(() => {
    setProductsRetry((current) => current + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (!slug || productsLoadingMore || !hasNext) return;
    const requestId = productsRequestId.current;
    const controller = new AbortController();
    loadMoreController.current = controller;
    setProductsLoadingMore(true);
    setProductsError(undefined);
    getSellerProducts(
      slug,
      {
        search: search.trim() || undefined,
        sortBy: sort,
        page: productPage + 1,
        limit: SELLER_PAGE_SIZE,
      },
      controller.signal,
    )
      .then(
        (result) => {
          if (
            controller.signal.aborted ||
            requestId !== productsRequestId.current
          )
            return;
          setProducts((current) => {
            const ids = new Set(current.map((item) => item.id));
            return [
              ...current,
              ...result.items.filter((item) => !ids.has(item.id)),
            ];
          });
          setProductPage(result.page);
          setProductTotal(result.total);
          setHasNext(result.hasNext);
        },
        (reason: unknown) => {
          if (
            controller.signal.aborted ||
            requestId !== productsRequestId.current
          )
            return;
          setProductsError(productErrorMessage(reason));
        },
      )
      .finally(() => {
        if (requestId === productsRequestId.current)
          setProductsLoadingMore(false);
        if (loadMoreController.current === controller)
          loadMoreController.current = undefined;
      });
  }, [hasNext, productPage, productsLoadingMore, search, slug, sort]);

  return {
    hasNext,
    loadMore,
    loadSeller,
    productPage,
    productTotal,
    products,
    productsError,
    productsLoading,
    productsLoadingMore,
    retryProducts,
    seller,
    sellerError,
    sellerLoading,
  };
}
