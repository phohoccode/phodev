import { useEffect, useState, useSyncExternalStore } from "react";
import { Box, Button, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProductImage } from "@/components/marketplace";
import { ProtectedPage } from "@/components/auth/protected-page";
import {
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
  SNACKBAR_MESSAGES,
  useAppSnackbar,
} from "@/components/feedback";
import {
  cartApi,
  getCachedCart,
  refreshCart,
  setCachedCart,
  subscribeCart,
  type CartItem,
} from "@/services/cart";
import { formatCurrency } from "@/utils/format";
import {
  getUserFacingErrorMessage,
  isAuthError,
} from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

function CartContent() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useAppSnackbar();
  const cart = useSyncExternalStore(
    subscribeCart,
    getCachedCart,
    getCachedCart,
  );
  const [loading, setLoading] = useState(!cart);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<string>();
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
  const load = () => {
    setLoading(true);
    setError(undefined);
    refreshCart().then(
      () => setLoading(false),
      (reason: unknown) => {
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải giỏ hàng. Vui lòng thử lại.",
          ),
        );
        setLoading(false);
      },
    );
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!cart?.items.length) setClearConfirmVisible(false);
  }, [cart?.items.length]);
  const remove = (item: CartItem) => {
    if (pending) return;
    setPending(item.id);
    setError(undefined);
    cartApi
      .removeItem(item.id)
      .then(
        (nextCart) => {
          setCachedCart(nextCart);
          showSuccess(SNACKBAR_MESSAGES.cartItemRemoved);
        },
        (reason: unknown) => {
          if (isAuthError(reason)) return;
          showError(
            getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.cartRemoveError),
          );
        },
      )
      .then(() => setPending(undefined));
  };
  const openClearConfirmation = () => {
    if (pending || !cart?.items.length) return;
    setError(undefined);
    setClearConfirmVisible(true);
  };
  const clear = async () => {
    if (pending || !cart?.items.length) return;
    setPending("clear");
    setError(undefined);
    try {
      const nextCart = await cartApi.clear();
      setCachedCart(nextCart);
      showSuccess(SNACKBAR_MESSAGES.cartCleared);
      setClearConfirmVisible(false);
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.cartClearError),
      );
    } finally {
      setPending(undefined);
    }
  };
  const cardClass =
    "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  const priceClass =
    "mt-2 block max-w-full truncate text-base font-semibold leading-tight tabular-nums text-brand-strong";
  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-4 flex items-end justify-between gap-2.5">
        <div>
          {cart?.items.length ? (
            <span className="min-w-0 break-words text-sm leading-tight text-muted">
              {cart.items.length} sản phẩm trong giỏ
            </span>
          ) : null}
        </div>
        {cart?.items.length ? (
          <Button
            size="small"
            variant="tertiary"
            type="danger"
            prefixIcon={
              pending === "clear" ? undefined : (
                <Icon icon="zi-delete" size={18} />
              )
            }
            loading={pending === "clear"}
            onClick={openClearConfirmation}
          >
            Xóa tất cả
          </Button>
        ) : null}
      </div>
      {loading ? (
        <LoadingState variant="list" label="Đang tải giỏ hàng..." />
      ) : error && !cart ? (
        <ErrorState message={error} onRetry={load} />
      ) : cart?.items.length ? (
        <>
          <div className="grid gap-2.5">
            {cart.items.map((item) => (
              <div
                className="flex min-w-0 items-center gap-2.5 rounded-mini-md border border-line bg-surface p-2.5 shadow-mini-row"
                key={item.id}
              >
                <ProductImage
                  className="h-16 w-16 shrink-0 rounded-lg object-cover"
                  src={item.product.thumbnailUrl}
                  alt={item.product.title}
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="line-clamp-2 block w-full overflow-hidden break-words p-0 text-left text-base font-semibold leading-tight text-ink"
                    onClick={() =>
                      navigate(ROUTES.productDetail(item.product.slug))
                    }
                  >
                    {item.product.title}
                  </button>
                  <Text size="small" className={mutedClass}>
                    {item.product.seller?.shopName ?? "PHODEV.STORE"}
                  </Text>
                  <Text className={priceClass}>
                    {formatCurrency(item.lineTotal)}
                  </Text>
                  {(item.product.status &&
                    item.product.status !== "approved") ||
                  item.product.deletedAt ? (
                    <Text
                      size="small"
                      className="mt-1 block break-words text-sm leading-tight text-danger"
                    >
                      Sản phẩm không còn khả dụng
                    </Text>
                  ) : null}
                </div>
                <Button
                  className="shrink-0"
                  size="small"
                  variant="tertiary"
                  type="danger"
                  prefixIcon={
                    pending === item.id ? undefined : (
                      <Icon icon="zi-delete" size={18} />
                    )
                  }
                  loading={pending === item.id}
                  onClick={() => remove(item)}
                >
                  Xóa
                </Button>
              </div>
            ))}
          </div>
          <Box className={`${cardClass} mt-4 grid gap-2.5`}>
            <Text className="flex min-w-0 items-baseline justify-between gap-3">
              Tạm tính{" "}
              <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                {formatCurrency(cart.subtotal)}
              </strong>
            </Text>
            {cart.discountTotal > 0 ? (
              <Text className="flex min-w-0 items-baseline justify-between gap-3">
                Giảm giá{" "}
                <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                  -{formatCurrency(cart.discountTotal)}
                </strong>
              </Text>
            ) : null}
            <Text className="flex min-w-0 items-baseline justify-between gap-3 border-t border-line pt-3 text-mini-total font-bold">
              Tổng{" "}
              <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                {formatCurrency(cart.total)}
              </strong>
            </Text>
            <Button fullWidth onClick={() => navigate(ROUTES.checkout)}>
              Tiếp tục thanh toán
            </Button>
        </Box>
          {error ? (
            <Text className="mt-3 block break-words text-sm leading-normal text-danger">
              {error}
            </Text>
          ) : null}
        </>
      ) : (
        <Box className={cardClass}>
          <EmptyState
            title="Giỏ hàng đang trống"
            message="Khám phá sản phẩm phù hợp với công việc của bạn."
          />
          <Button fullWidth onClick={() => navigate(ROUTES.products)}>
            Khám phá sản phẩm
          </Button>
          </Box>
      )}
      <ConfirmModal
        visible={clearConfirmVisible}
        title="Xóa toàn bộ giỏ hàng?"
        description={`Bạn có chắc muốn xóa tất cả ${cart?.items.length ?? 0} sản phẩm khỏi giỏ hàng?`}
        cancelText="Giữ lại"
        confirmText="Xóa tất cả"
        tone="danger"
        loading={pending === "clear"}
        error={clearConfirmVisible ? error : undefined}
        onCancel={() => setClearConfirmVisible(false)}
        onConfirm={() => void clear()}
      />
    </Page>
  );
}

export default function CartPage() {
  return (
    <ProtectedPage>
      <CartContent />
    </ProtectedPage>
  );
}
