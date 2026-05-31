"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import {
  CART_CHANGED_EVENT,
  emitCartChanged,
  findCartItem,
} from "@/lib/cart-state";
import { cartApi } from "@/lib/commerce";
import { VI } from "@/lib/i18n/vi";
import type { CartItem } from "@/types/order";

interface AddToCartButtonProps {
  productId: string;
  compact?: boolean;
}

export function AddToCartButton({ productId, compact }: AddToCartButtonProps) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(false);
  const [cartItem, setCartItem] = useState<CartItem | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCartState() {
      try {
        const cart = await cartApi.getCart();
        if (active) setCartItem(findCartItem(cart, productId));
      } catch {
        if (active) setCartItem(null);
      }
    }

    function sync(event: Event) {
      const cart = (event as CustomEvent).detail ?? null;
      setCartItem(findCartItem(cart, productId));
    }

    void loadCartState();
    window.addEventListener(CART_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(CART_CHANGED_EVENT, sync);
    };
  }, [productId]);

  async function handleToggle() {
    setLoading(true);
    setMessage("");

    try {
      const cart = cartItem
        ? await cartApi.removeItem(cartItem.id)
        : await cartApi.addItem(productId);
      setCartItem(findCartItem(cart, productId));
      emitCartChanged(cart);
      setType("success");
      setMessage(cartItem ? VI.CART.REMOVED_FROM_CART : VI.CART.ADDED_TO_CART);
      router.refresh();
    } catch (error) {
      setType("error");
      setMessage(
        error instanceof Error ? error.message : VI.MESSAGES.CANNOT_UPDATE_CART,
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
        onClick={handleToggle}
        disabled={loading}
        aria-label={cartItem ? VI.CART.REMOVE_FROM_CART : VI.CART.ADD_TO_CART}
      >
        {cartItem ? (
          <Trash2 className="h-4 w-4" />
        ) : (
          <ShoppingCart className="h-4 w-4" />
        )}
        {compact
          ? null
          : loading
            ? VI.COMMON.UPDATING
            : cartItem
              ? VI.CART.REMOVE_FROM_CART
              : VI.CART.ADD_TO_CART}
      </Button>
      <Toast message={message} type={type} />
    </>
  );
}
