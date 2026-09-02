import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SwiperRefObject } from "zmp-ui/swiper";
import { SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import { getProduct, getProductReviews, type MarketplaceProduct } from "@/services/marketplace";
import { getUserFacingErrorMessage, isAuthError } from "@/services/api/errors";
import { useMiniAppAuth } from "@/services/auth";
import { cartApi, setCachedCart } from "@/services/cart";

export function useProductDetail(id: string | undefined) {
  const { showSuccess, showError } = useAppSnackbar();
  const { state: authState, error: authError, login } = useMiniAppAuth();
  const [product, setProduct] = useState<MarketplaceProduct>();
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsHasNext, setReviewsHasNext] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeImage, setActiveImage] = useState(0);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImageId, setViewerImageId] = useState<string>();
  const viewerImageIdRef = useRef<string>();
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [loadedImageIds, setLoadedImageIds] = useState<Set<string>>(
    () => new Set(),
  );
  const swiperRef = useRef<SwiperRefObject>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [resumeAdd, setResumeAdd] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    getProduct(id, controller.signal).then(
      (value) => {
        setProduct(value);
        setReviewsPage(1);
        setReviewsHasNext((value.reviews?.length ?? 0) < value.reviewCount);
        setActiveImage(0);
        setViewerVisible(false);
        setViewerImageId(undefined);
        viewerImageIdRef.current = undefined;
        setFailedImageIds(new Set());
        setLoadedImageIds(new Set());
        setLoading(false);
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          getUserFacingErrorMessage(
            reason,
            "Sản phẩm không tồn tại hoặc đã được gỡ khỏi gian hàng.",
          ),
        );
        setLoading(false);
      },
    );
    return controller;
  }, [id]);

  useEffect(() => {
    const controller = load();
    return () => controller?.abort();
  }, [load]);

  const loadMoreReviews = useCallback(async () => {
    if (!product || reviewsLoading || !reviewsHasNext) return;
    setReviewsLoading(true);
    try {
      const result = await getProductReviews(product.id, reviewsPage + 1, 20);
      setProduct((current) => {
        if (!current) return current;
        const currentReviews = current.reviews ?? [];
        const existing = new Set(currentReviews.map((review) => review.id));
        return {
          ...current,
          reviews: [
            ...currentReviews,
            ...result.items.filter((review) => !existing.has(review.id)),
          ],
        };
      });
      setReviewsPage(result.page);
      setReviewsHasNext(result.hasNext);
    } catch (reason: unknown) {
      showError(
        getUserFacingErrorMessage(reason, "Khong the tai them danh gia."),
      );
    } finally {
      setReviewsLoading(false);
    }
  }, [product, reviewsHasNext, reviewsLoading, reviewsPage, showError]);

  useEffect(() => {
    if (resumeAdd && authState === "AUTHENTICATED" && product) {
      setResumeAdd(false);
      setAdding(true);
      cartApi
        .addItem(product.id)
        .then(
          (cart) => {
            setCachedCart(cart);
            setAdded(true);
            showSuccess(SNACKBAR_MESSAGES.cartAdded);
          },
          (reason: unknown) => {
            if (isAuthError(reason)) return;
            showError(
              getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.cartAddError),
            );
          },
        )
        .finally(() => setAdding(false));
    }
  }, [authState, product, resumeAdd, showError, showSuccess]);

  useEffect(() => {
    if (!product) return;
    setViewerVisible(false);
    setViewerImageId(undefined);
    viewerImageIdRef.current = undefined;
    setFailedImageIds(new Set());
    setLoadedImageIds(new Set());
    swiperRef.current?.goTo(0);
  }, [product?.id]);

  const images = useMemo(() => {
    if (!product) return [];
    const sourceImages = product.images.reduce<MarketplaceProduct["images"]>(
      (validImages, image) => {
        const url = image.url.trim();
        if (url) validImages.push({ ...image, url });
        return validImages;
      },
      [],
    );
    const primaryImage = product.image?.trim();
    return sourceImages.length
      ? sourceImages
      : primaryImage
        ? [{ id: "primary", url: primaryImage, alt: product.title }]
        : [{ id: "fallback", url: "", alt: product.title }];
  }, [product]);

  const viewableImages = useMemo(
    () => images.filter((image) => image.url && !failedImageIds.has(image.id)),
    [failedImageIds, images],
  );
  const viewerImages = useMemo(
    () =>
      viewableImages.map((image) => ({
        src: image.url,
        alt: image.alt ?? product?.title,
      })),
    [product?.title, viewableImages],
  );
  const viewerActiveIndex = Math.max(
    0,
    viewableImages.findIndex((image) => image.id === viewerImageId),
  );

  const markImageLoaded = useCallback((imageId: string) => {
    setLoadedImageIds((current) => {
      if (current.has(imageId)) return current;
      const next = new Set(current);
      next.add(imageId);
      return next;
    });
  }, []);

  const markImageFailed = useCallback((imageId: string) => {
    setFailedImageIds((current) => {
      if (current.has(imageId)) return current;
      const next = new Set(current);
      next.add(imageId);
      return next;
    });
    setLoadedImageIds((current) => {
      if (!current.has(imageId)) return current;
      const next = new Set(current);
      next.delete(imageId);
      return next;
    });
    if (viewerImageIdRef.current === imageId) {
      setViewerVisible(false);
      viewerImageIdRef.current = undefined;
    }
    setViewerImageId((current) => (current === imageId ? undefined : current));
  }, []);

  const openViewer = useCallback(
    (imageId: string, index: number) => {
      const viewerIndex = viewableImages.findIndex(
        (image) => image.id === imageId,
      );
      if (viewerIndex < 0) return;
      setActiveImage(index);
      setViewerImageId(imageId);
      viewerImageIdRef.current = imageId;
      setViewerVisible(true);
    },
    [viewableImages],
  );

  const closeViewer = useCallback(() => {
    setViewerVisible(false);
    setViewerImageId(undefined);
    viewerImageIdRef.current = undefined;
  }, []);

  const handleAddToCart = useCallback(() => {
    if (authState !== "AUTHENTICATED") {
      setResumeAdd(true);
      void login();
    } else {
      setResumeAdd(true);
    }
  }, [authState, login]);

  return {
    activeImage,
    added,
    adding,
    authError,
    authState,
    closeViewer,
    error,
    failedImageIds,
    handleAddToCart,
    images,
    loadedImageIds,
    load,
    loading,
    loadMoreReviews,
    markImageFailed,
    markImageLoaded,
    openViewer,
    product,
    reviewsHasNext,
    reviewsLoading,
    setActiveImage,
    setViewerImageId,
    setViewerVisible,
    swiperRef,
    viewerActiveIndex,
    viewerImages,
    viewerVisible,
  };
}
