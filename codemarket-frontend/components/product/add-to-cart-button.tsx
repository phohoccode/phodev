"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShoppingCart } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import {
  CART_CHANGED_EVENT,
  emitCartChanged,
  findCartItem,
  getCachedCart,
  getSharedCart,
} from "@/lib/cart-state";
import { cartApi } from "@/lib/commerce";
import { VI } from "@/lib/i18n/vi";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { Cart, CartItem } from "@/types/order";

interface AddToCartButtonProps {
  productId: string;
  compact?: boolean;
}

export function AddToCartButton({ productId, compact }: AddToCartButtonProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(false);
  const [cartItem, setCartItem] = useState<CartItem | null>(null);
  const userId = user?.id;

  useEffect(() => {
    let active = true;

    async function loadCartState() {
      if (authLoading) return;
      if (!userId) {
        setCartItem(null);
        return;
      }

      const cachedCart = getCachedCart();
      if (cachedCart !== undefined) {
        setCartItem(findCartItem(cachedCart, productId));
        return;
      }

      try {
        const cart = await getSharedCart(cartApi.getCart);
        if (active) setCartItem(findCartItem(cart, productId));
      } catch {
        if (active) setCartItem(null);
      }
    }

    function sync(event: Event) {
      const cart = (event as CustomEvent<Cart | null>).detail ?? null;
      setCartItem(findCartItem(cart, productId));
    }

    void loadCartState();
    window.addEventListener(CART_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(CART_CHANGED_EVENT, sync);
    };
  }, [authLoading, productId, userId]);

  async function handleAdd() {
    if (!userId) {
      router.push("/login");
      return;
    }

    setMessage("");

    if (cartItem) {
      setType("success");
      setMessage(VI.CART.ALREADY_IN_CART);
      window.setTimeout(() => setMessage(""), 2600);
      return;
    }

    setLoading(true);
    try {
      const cart = await cartApi.addItem(productId);
      setCartItem(findCartItem(cart, productId));
      emitCartChanged(cart);
      setType("success");
      setMessage(VI.CART.ADDED_TO_CART);
      router.refresh();
    } catch (error) {
      setType("error");
      setMessage(
        getUserFacingErrorMessage(error, VI.MESSAGES.CANNOT_UPDATE_CART),
      );
    } finally {
      setLoading(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="yellow"
        className={compact ? "w-12 px-0" : "w-full"}
        onClick={handleAdd}
        disabled={loading}
        aria-label={cartItem ? VI.CART.ALREADY_IN_CART : VI.CART.ADD_TO_CART}
      >
        {loading ? (
          <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
        ) : cartItem ? (
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
        ) : (
          <ShoppingCart aria-hidden="true" className="h-4 w-4 shrink-0" />
        )}
        {compact
          ? null
          : loading
            ? VI.COMMON.UPDATING
            : cartItem
              ? VI.CART.ALREADY_IN_CART
              : VI.CART.ADD_TO_CART}
      </Button>
      <Toast message={message} type={type} />
    </>
  );
}
