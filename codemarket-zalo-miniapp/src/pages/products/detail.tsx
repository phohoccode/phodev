import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate, useParams } from "zmp-ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { ProductImage } from "@/components/marketplace";
import { getProduct, type MarketplaceProduct } from "@/services/marketplace";
import { formatCurrency } from "@/utils/format";
import { userFacingErrorMessage, ApiError } from "@/services/api/errors";
import { useMiniAppAuth } from "@/services/auth";
import { cartApi, setCachedCart } from "@/services/cart";

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { state, login } = useMiniAppAuth();
  const [product, setProduct] = useState<MarketplaceProduct>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeImage, setActiveImage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [resumeAdd, setResumeAdd] = useState(false);
  const [actionError, setActionError] = useState<string>();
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
        setLoading(false);
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof ApiError && reason.status === 404
              ? "Sản phẩm không tồn tại hoặc đã được gỡ khỏi gian hàng."
              : userFacingErrorMessage(reason),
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
          },
          (reason: unknown) => setActionError(userFacingErrorMessage(reason)),
        )
        .then(() => setAdding(false));
    }
  }, [resumeAdd, state, product]);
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
  const images = product.images.length
    ? product.images
    : [{ id: "fallback", url: product.image, alt: product.title }];
  return (
    <Page className="min-h-page w-full min-w-0">
      <Box className={cardClass}>
        <div className="-mx-0.5 mb-4">
          <ProductImage
            className="aspect-gallery block w-full rounded-[14px] bg-surface-muted object-contain"
            src={images[activeImage]?.url}
            alt={images[activeImage]?.alt ?? product.title}
            loading="eager"
          />
          {images.length > 1 ? (
            <div className="scrollbar-none flex gap-2 overflow-x-auto px-0.5 pb-0.5 pt-2.5">
              {images.map((image, index) => (
                <button
                  type="button"
                  className={`h-12 w-[58px] shrink-0 overflow-hidden rounded-[9px] border-2 bg-surface-muted p-0 ${index === activeImage ? "border-brand" : "border-transparent"}`}
                  key={image.id}
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-pressed={index === activeImage}
                  onClick={() => setActiveImage(index)}
                >
                    <ProductImage className="h-full w-full object-cover" src={image.url} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Text.Title size="xLarge" className="break-words">{product.title}</Text.Title>
        <Text className="mt-2 block max-w-full truncate text-[22px] font-bold leading-tight tabular-nums text-brand-strong">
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
              setActionError(undefined);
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
        </div>
        {actionError ? (
          <Text className="mt-3 block break-words text-sm leading-normal text-danger">{actionError}</Text>
        ) : null}
      </Box>
      <Box className={cardClass}>
        {product.seller ? (
          <button
            type="button"
            className="mb-[18px] flex w-full min-w-0 items-center gap-2.5 text-left text-ink"
            onClick={() =>
              navigate(
                `/sellers/${encodeURIComponent(product.seller?.slug ?? "")}`,
              )
            }
          >
            <span className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[13px] bg-brand font-bold text-white">
              {product.seller.shopName.charAt(0).toUpperCase()}
            </span>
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
