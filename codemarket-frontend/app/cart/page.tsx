"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Receipt, ShoppingCart, Trash2 } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { emitCartChanged } from "@/lib/cart-state";
import { cartApi } from "@/lib/commerce";
import { mediaUrl } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { Cart, CartItem } from "@/types/order";

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  async function loadCart() {
    setLoading(true);
    try {
      const nextCart = await cartApi.getCart();
      setCart(nextCart);
      emitCartChanged(nextCart);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setLoading(false);
    }
  }

  async function updateQuantity(itemId: string, quantity: number) {
    if (quantity < 1) return;
    setPendingItemId(itemId);
    try {
      const nextCart = await cartApi.updateItem(itemId, quantity);
      setCart(nextCart);
      emitCartChanged(nextCart);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setPendingItemId(null);
    }
  }

  async function removeItem(itemId: string) {
    setPendingItemId(itemId);
    try {
      const nextCart = await cartApi.removeItem(itemId);
      setCart(nextCart);
      emitCartChanged(nextCart);
      setToastType("success");
      setMessage(VI.PRODUCTS.REMOVED_FROM_CART);
      window.setTimeout(() => setMessage(""), 2200);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setPendingItemId(null);
    }
  }

  useEffect(() => {
    void loadCart();
  }, []);

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.CART.CART}
        </p>
        <h3 className="mt-2 neo-card-title">
          Kiểm tra lại sản phẩm đã chọn trước khi tiến hành thanh toán
        </h3>
      </div>

      {loading ? (
        <div className="neo-card p-6 font-black">{VI.COMMON.LOADING}</div>
      ) : null}

      {!loading && (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">{VI.EMPTY_STATES.CART_EMPTY}</h2>
          <p className="mt-2 text-sm font-semibold text-muted">
            Thêm mã nguồn hoặc template trước khi thanh toán
          </p>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            Khám phá thêm sản phẩm
          </Link>
        </div>
      ) : null}

      {!loading && cart && cart.items.length > 0 ? (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
          <section className="grid gap-4">
            {cart.items.map((item) => (
              <article key={item.id} className="neo-card bg-white p-4">
                <div className="grid min-w-0 gap-4 sm:grid-cols-[120px_minmax(0,1fr)] lg:grid-cols-[120px_minmax(0,1fr)_auto] lg:items-end">
                  <Link
                    href={`/products/${item.product.slug}`}
                    className="relative aspect-square w-full overflow-hidden border-2 border-black bg-surface shadow-brutal-sm sm:w-[120px]"
                    aria-label={`Xem chi tiết ${item.product.title}`}
                  >
                    <ImageWithLoading
                      src={cartItemImage(item)}
                      alt={item.product.title}
                      wrapperClassName="h-full w-full"
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="min-w-0 self-center">
                    <Link
                      href={`/products/${item.product.slug}`}
                      className="line-clamp-2 break-words text-lg font-black uppercase text-black sm:text-xl"
                      title={item.product.title}
                    >
                      {item.product.title}
                    </Link>
                    <p
                      className="mt-1 truncate text-sm font-semibold text-muted"
                      title={item.product.category.name}
                    >
                      {item.product.category.name}
                    </p>
                    <p
                      className="mt-3 text-sm font-black text-black tabular-nums"
                      title={formatCurrency(item.price)}
                    >
                      {formatCurrency(item.price)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2 sm:flex-nowrap lg:col-span-1 justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      className="!h-10 px-0"
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      disabled={pendingItemId === item.id || item.quantity <= 1}
                    >
                      <Minus size={16} />
                    </Button>
                    <span className="grid h-10 min-w-12 place-items-center border-2 border-black bg-acid px-3 font-black shadow-brutal-sm">
                      {item.quantity}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      className="!h-10 px-0"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      disabled={pendingItemId === item.id}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="pink"
                      className="!h-10 px-0"
                      onClick={() => removeItem(item.id)}
                      disabled={pendingItemId === item.id}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 neo-card-title flex items-center gap-1">
              <Receipt />
              Chi tiết đơn hàng
            </h2>
            <div className="mt-4 flex justify-between text-sm font-black uppercase">
              <span>Số lượng sản phẩm</span>
              <span>{cart.itemCount}</span>
            </div>
            <div className="mt-3 flex min-w-0 justify-between gap-3 text-lg font-black sm:text-xl">
              <span>{VI.CART.CART_TOTAL}</span>
              <span
                className="min-w-0 break-words text-right tracking-tight tabular-nums"
                title={formatCurrency(cart.subtotal)}
              >
                {formatCurrency(cart.subtotal)}
              </span>
            </div>
            <Link
              href="/checkout"
              className={buttonClassName("pink", "mt-5 w-full")}
            >
              <ShoppingCart size={18} />
              Thanh toán ngay
            </Link>
          </aside>
        </div>
      ) : null}

      <Toast message={message} type={toastType} />
    </div>
  );
}

function cartItemImage(item: CartItem) {
  return mediaUrl(item.product.thumbnailUrl) || "/placeholder-product.png";
}
