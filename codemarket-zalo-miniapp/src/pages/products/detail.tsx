import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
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
      <Page className="mini-page">
        <LoadingState />
      </Page>
    );
  if (error)
    return (
      <Page className="mini-page">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  if (!product)
    return (
      <Page className="mini-page">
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
    <Page className="mini-page">
      <Box className="section-card">
        <div className="market-gallery">
          <ProductImage
            className="market-gallery__main"
            src={images[activeImage]?.url}
            alt={images[activeImage]?.alt ?? product.title}
            loading="eager"
          />
          {images.length > 1 ? (
            <div className="market-gallery__thumbs">
              {images.map((image, index) => (
                <button
                  type="button"
                  className={
                    index === activeImage
                      ? "market-gallery__thumb is-active"
                      : "market-gallery__thumb"
                  }
                  key={image.id}
                  onClick={() => setActiveImage(index)}
                >
                  <ProductImage src={image.url} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Text.Title size="xLarge">{product.title}</Text.Title>
        <Text className="market-detail__price">
          {formatCurrency(product.price)}
        </Text>
        <Text className="market-detail__rating">
          ★ {product.averageRating.toFixed(1)} · {product.reviewCount} đánh giá
          · {product.salesCount} lượt bán
        </Text>
        {product.category ? (
          <Text size="small" className="market-muted">
            Danh mục: {product.category.name}
          </Text>
        ) : null}
        <Button
          fullWidth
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
        {actionError ? (
          <Text className="auth-card__error">{actionError}</Text>
        ) : null}
      </Box>
      <Box className="section-card">
        {product.seller ? (
          <button
            type="button"
            className="market-seller"
            onClick={() =>
              navigate(
                `/sellers/${encodeURIComponent(product.seller?.slug ?? "")}`,
              )
            }
          >
            <span className="market-seller__avatar">
              {product.seller.shopName.charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{product.seller.shopName}</strong>
              <small>Gian hàng người bán</small>
            </span>
          </button>
        ) : null}
        <Text.Title size="normal">Mô tả sản phẩm</Text.Title>
        <Text className="market-description">
          {product.description ?? product.shortDescription ?? "Chưa có mô tả."}
        </Text>
        {product.technologies.length ? (
          <div className="market-tags">
            {product.technologies.map((technology) => (
              <span key={technology}>{technology}</span>
            ))}
          </div>
        ) : null}
      </Box>
      <Box className="section-card">
        <Text.Title size="normal">Đánh giá gần đây</Text.Title>
        {product.reviews?.length ? (
          product.reviews.slice(0, 3).map((review) => (
            <div className="market-review" key={review.id}>
              <Text>
                ★ {review.rating} ·{" "}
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
