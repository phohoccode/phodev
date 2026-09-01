import { useEffect, useState, useSyncExternalStore } from "react";
import { SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import {
  cartApi,
  getCachedCart,
  refreshCart,
  setCachedCart,
  subscribeCart,
  type CartItem,
} from "@/services/cart";
import { getUserFacingErrorMessage, isAuthError } from "@/services/api/errors";

export function useCart() {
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
            getUserFacingErrorMessage(
              reason,
              SNACKBAR_MESSAGES.cartRemoveError,
            ),
          );
        },
      )
      .finally(() => setPending(undefined));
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

  return {
    cart,
    clear,
    clearConfirmVisible,
    error,
    load,
    loading,
    openClearConfirmation,
    pending,
    remove,
    setClearConfirmVisible,
  };
}
