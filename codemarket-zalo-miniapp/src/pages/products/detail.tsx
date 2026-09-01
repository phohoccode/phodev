import { useEffect, useRef, useState } from "react";
import { Box, Button, Icon, ImageViewer, Page, Swiper, Text, useNavigate, useParams } from "zmp-ui";
import type { SwiperRefObject } from "zmp-ui/swiper";
import { EmptyState, ErrorState, LoadingState, SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import { ProductImage } from "@/components/marketplace";
import { FallbackAvatar } from "@/components/fallback-avatar";
import { getProduct, type MarketplaceProduct } from "@/services/marketplace";
import { formatCurrency } from "@/utils/format";
import {
  getUserFacingErrorMessage,
  isAuthError,
} from "@/services/api/errors";
import { useMiniAppAuth } from "@/services/auth";
import { cartApi, setCachedCart } from "@/services/cart";
import { useOverlayScrollLock } from "@/hooks/use-overlay-scroll-lock";

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pageAnchorRef = useRef<HTMLSpanElement>(null);
  const { showSuccess, showError } = useAppSnackbar();
  const { state, error: authError, login } = useMiniAppAuth();
  const [product, setProduct] = useState<MarketplaceProduct>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeImage, setActiveImage] = useState(0);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImageId, setViewerImageId] = useState<string>();
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set());
  const [loadedImageIds, setLoadedImageIds] = useState<Set<string>>(() => new Set());
  const swiperRef = useRef<SwiperRefObject>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [resumeAdd, setResumeAdd] = useState(false);
  useOverlayScrollLock(viewerVisible, pageAnchorRef);
  const cardClass = "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const load = () => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    getProduct(id, controller.signal).then(
      (value) => {
        setProduct(value);
        setActiveImage(0);
        setViewerVisible(false);
        setViewerImageId(undefined);
        setFailedImageIds(new Set());
        setLoadedImageIds(new Set());
        setLoading(false);
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            getUserFacingErrorMessage(
              reason,
              "Sản phẩm không tồn tại hoặc đã được gỡ khỏi gian hàng.",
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
    return () => controller?.abort();
  }, [id]);
  useEffect(() => {
    if (resumeAdd && state === "AUTHENTICATED" && product) {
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
      .then(() => setAdding(false));
    }
  }, [resumeAdd, showError, showSuccess, state, product]);
  useEffect(() => {
    if (!product) return;
    setViewerVisible(false);
    setViewerImageId(undefined);
    setFailedImageIds(new Set());
    setLoadedImageIds(new Set());
    swiperRef.current?.goTo(0);
  }, [product?.id]);
  if (loading)
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState />
      </Page>
    );
  if (error)
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  if (!product)
    return (
      <Page className="min-h-page w-full min-w-0">
        <EmptyState title="Không tìm thấy sản phẩm" />
        <Button fullWidth onClick={() => navigate(-1)}>
          Quay lại
        </Button>
      </Page>
    );
  const sourceImages = product.images.reduce<MarketplaceProduct["images"]>(
    (validImages, image) => {
      const url = image.url.trim();
      if (url) validImages.push({ ...image, url });
      return validImages;
    },
    [],
  );
  const primaryImage = product.image?.trim();
  const images = sourceImages.length
    ? sourceImages
    : primaryImage
      ? [{ id: "primary", url: primaryImage, alt: product.title }]
      : [{ id: "fallback", url: "", alt: product.title }];
  const viewableImages = images.filter(
    (image) => image.url && !failedImageIds.has(image.id),
  );
  const viewerImages = viewableImages.map((image) => ({
    src: image.url,
    alt: image.alt ?? product.title,
  }));
  const viewerActiveIndex = Math.max(
    0,
    viewableImages.findIndex((image) => image.id === viewerImageId),
  );
  const markImageLoaded = (imageId: string) => {
    setLoadedImageIds((current) => {
      if (current.has(imageId)) return current;
      const next = new Set(current);
      next.add(imageId);
      return next;
    });
  };
  const markImageFailed = (imageId: string) => {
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
    if (viewerImageId === imageId) {
      setViewerImageId(undefined);
      setViewerVisible(false);
    }
  };
  return (
    <Page className="min-h-page w-full min-w-0">
      <span ref={pageAnchorRef} className="hidden" aria-hidden="true" />
      <Box className={cardClass}>
        <div className="-mx-0.5 mb-4">
          <div className="relative aspect-gallery w-full overflow-hidden rounded-mini-xl bg-surface-muted">
            <Swiper
              key={product.id}
              ref={swiperRef}
              className="absolute inset-0 h-full w-full rounded-mini-xl bg-surface-muted [&_.zaui-swiper-item]:h-full [&_.zaui-swiper-wrapper]:h-full"
              defaultActive={activeImage}
              dots={images.length > 1}
              afterChange={setActiveImage}
            >
              {images.map((image, index) => {
                  const imageLoaded = loadedImageIds.has(image.id);
                  const canPreview = Boolean(image.url && imageLoaded);
                  const imageContent = (
                    <ProductImage
                      className="block h-full w-full max-w-full bg-surface-muted object-contain"
                      src={image.url}
                      alt={image.alt ?? product.title}
                      loading="eager"
                      onLoad={() => markImageLoaded(image.id)}
                      onError={() => markImageFailed(image.id)}
                    />
                  );
                  return (
                    <Swiper.Slide className="h-full" key={image.id}>
                      {canPreview ? (
                        <button
                          type="button"
                          className="block h-full w-full cursor-zoom-in appearance-none border-0 bg-transparent p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                          aria-label={`Mở ảnh ${index + 1} của ${product.title}`}
                          onClick={() => {
                            const viewerIndex = viewableImages.findIndex(
                              (viewerImage) => viewerImage.id === image.id,
                            );
                            if (viewerIndex < 0) return;
                            setActiveImage(index);
                            setViewerImageId(image.id);
                            setViewerVisible(true);
                          }}
                        >
                          {imageContent}
                        </button>
                      ) : (
                        <div className="block h-full w-full">{imageContent}</div>
                      )}
                    </Swiper.Slide>
                  );
              })}
            </Swiper>
          </div>
          {images.length > 1 ? (
            <div className="scrollbar-none flex gap-2 overflow-x-auto px-0.5 pb-0.5 pt-2.5">
              {images.map((image, index) => (
                <button
                  type="button"
                  className={`h-12 w-[58px] shrink-0 overflow-hidden rounded-[9px] border-2 bg-surface-muted p-0 ${index === activeImage ? "border-brand" : "border-transparent"}`}
                  key={image.id}
                  aria-label={!image.url || failedImageIds.has(image.id) ? `Ảnh ${index + 1} không khả dụng` : `Xem ảnh ${index + 1}`}
                  aria-pressed={index === activeImage}
                  disabled={!image.url || failedImageIds.has(image.id)}
                  onClick={() => {
                    setActiveImage(index);
                    swiperRef.current?.goTo(index);
                  }}
                >
                  <ProductImage
                    className="h-full w-full object-cover"
                    src={image.url}
                    alt=""
                    onLoad={() => markImageLoaded(image.id)}
                    onError={() => markImageFailed(image.id)}
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Text.Title size="xLarge" className="break-words">{product.title}</Text.Title>
        <Text className="mt-2 block max-w-full truncate text-mini-price font-bold leading-tight tabular-nums text-brand-strong">
          {formatCurrency(product.price)}
        </Text>
        <Text className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-ink-soft">
          <span aria-hidden="true"><Icon icon="zi-star-solid" size={14} /></span> {product.averageRating.toFixed(1)} · {product.reviewCount} đánh giá
          · {product.salesCount} lượt bán
        </Text>
        {product.category ? (
          <Text size="small" className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted">
            Danh mục: {product.category.name}
          </Text>
        ) : null}
        <div className="mt-4">
          <Button
            fullWidth
            prefixIcon={adding || added ? undefined : <Icon icon="zi-plus-circle" size={18} />}
            loading={adding}
            disabled={added}
            onClick={() => {
              if (state !== "AUTHENTICATED") {
                setResumeAdd(true);
                void login();
              } else {
                setResumeAdd(true);
              }
            }}
          >
            {added ? "Đã thêm vào giỏ" : "Thêm vào giỏ"}
          </Button>
          {state === "ERROR" && authError ? (
            <Text role="alert" className="mt-2.5 block break-words text-sm leading-normal text-danger">
              {authError}
            </Text>
          ) : null}
        </div>
      </Box>
      {viewerImages.length ? <ImageViewer images={viewerImages} activeIndex={viewerActiveIndex} visible={viewerVisible} onClose={() => { setViewerVisible(false); setViewerImageId(undefined); }} /> : null}
      <Box className={cardClass}>
        {product.seller ? (
          <button
            type="button"
            className="mb-4.5 flex w-full min-w-0 items-center gap-2.5 text-left text-ink"
            onClick={() =>
              navigate(
                `/sellers/${encodeURIComponent(product.seller?.slug ?? "")}`,
              )
            }
          >
            <FallbackAvatar src={product.seller.avatarUrl} name={product.seller.shopName} size={42} />
            <span className="min-w-0 break-words">
              <strong className="block break-words">{product.seller.shopName}</strong>
              <small className="mt-0.5 block text-xs leading-tight text-muted">Gian hàng người bán</small>
            </span>
            <span className="ml-auto shrink-0 text-muted" aria-hidden="true"><Icon icon="zi-chevron-right" size={18} /></span>
          </button>
        ) : null}
        <Text.Title size="normal">Mô tả sản phẩm</Text.Title>
        <Text className="mt-2.5 block whitespace-pre-wrap break-words leading-relaxed text-ink-soft">
          {product.description ?? product.shortDescription ?? "Chưa có mô tả."}
        </Text>
        {product.technologies.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.technologies.map((technology) => (
              <span className="rounded-full bg-brand-soft px-2 py-1 text-xs font-medium leading-tight text-brand-strong" key={technology}>{technology}</span>
            ))}
          </div>
        ) : null}
      </Box>
      <Box className={cardClass}>
        <Text.Title size="normal">Đánh giá gần đây</Text.Title>
        {product.reviews?.length ? (
          product.reviews.slice(0, 3).map((review) => (
            <div className="border-t border-line py-3 first:mt-2.5" key={review.id}>
              <Text>
                <span aria-hidden="true"><Icon icon="zi-star-solid" size={14} /></span> {review.rating} ·{" "}
                {review.user?.fullName ?? review.user?.username ?? "Người dùng"}
              </Text>
              {review.content ? (
                <Text size="small">{review.content}</Text>
              ) : null}
            </div>
          ))
        ) : (
          <EmptyState
            title="Chưa có đánh giá"
            message="Hãy là người đầu tiên trải nghiệm sản phẩm."
          />
        )}
      </Box>
    </Page>
  );
}
