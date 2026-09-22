"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/common/error-state";
import { ArrowRight, Receipt, ShoppingCart, TicketPercent, Trash2, X } from "lucide-react";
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
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [couponCodes, setCouponCodes] = useState<Record<string, string>>({});

  async function loadCart() {
    setLoading(true);
    setLoadError("");
    try {
      const nextCart = await cartApi.getCart();
      setCart(nextCart);
      emitCartChanged(nextCart);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Không thể tải giỏ hàng.",
      );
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

  async function applyCoupon(itemId: string) {
    const code = couponCodes[itemId]?.trim();
    if (!code) {
      setToastType("error");
      setMessage("Vui lòng nhập mã giảm giá.");
      return;
    }
    setPendingItemId(itemId);
    try {
      const nextCart = await cartApi.applyCoupon(itemId, code);
      setCart(nextCart);
      emitCartChanged(nextCart);
      setToastType("success");
      setMessage(`Đã áp dụng mã ${code.toUpperCase()}.`);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể áp dụng mã giảm giá.",
      );
    } finally {
      setPendingItemId(null);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  async function removeCoupon(itemId: string) {
    setPendingItemId(itemId);
    try {
      const nextCart = await cartApi.removeCoupon(itemId);
      setCart(nextCart);
      emitCartChanged(nextCart);
      setCouponCodes((current) => ({ ...current, [itemId]: "" }));
      setToastType("success");
      setMessage("Đã xóa mã giảm giá.");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể xóa mã giảm giá.",
      );
    } finally {
      setPendingItemId(null);
      window.setTimeout(() => setMessage(""), 2600);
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

      {!loading && loadError ? (
        <ErrorState message="Không thể tải giỏ hàng. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">{VI.EMPTY_STATES.CART_EMPTY}</h2>
          <p className="mt-2 text-sm font-semibold text-muted">
            Thêm mã nguồn hoặc template trước khi thanh toán
          </p>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            Khám phá thêm sản phẩm
          </Link>
        </div>
      ) : null}

      {!loading && cart && cart.items.length > 0 ? (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
          <section className="grid gap-4">
            {cart.items.map((item) => (
              <article key={item.id} className="neo-card bg-white p-4">
                <div className="grid min-w-0 gap-4 sm:grid-cols-[160px_minmax(0,1fr)] lg:grid-cols-[160px_minmax(0,1fr)_auto] lg:items-end">
                  <Link
                    href={`/products/${item.product.slug}`}
                    className="relative aspect-video w-full overflow-hidden border-2 border-black bg-surface shadow-brutal-sm sm:w-[160px]"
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
                      className="line-clamp-2 hover:underline break-words text-lg font-black uppercase text-black sm:text-xl"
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
                      variant="pink"
                      className="!h-10 px-3"
                      onClick={() => removeItem(item.id)}
                      disabled={pendingItemId === item.id}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                      Xóa
                    </Button>
                  </div>
                </div>
                <div className="mt-4 border-t-2 border-black pt-4">
                  <label
                    htmlFor={`coupon-${item.id}`}
                    className="flex items-center gap-2 text-xs font-black uppercase"
                  >
                    <TicketPercent aria-hidden="true" className="h-4 w-4" /> Mã giảm giá cho sản
                    phẩm này
                  </label>
                  <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <input
                      id={`coupon-${item.id}`}
                      value={couponCodes[item.id] ?? item.coupon?.code ?? ""}
                      onChange={(event) =>
                        setCouponCodes((current) => ({
                          ...current,
                          [item.id]: event.target.value.toUpperCase(),
                        }))
                      }
                      className="neo-input min-w-0"
                      placeholder="PHODEV20"
                      maxLength={30}
                      disabled={pendingItemId === item.id}
                    />
                    <Button
                      type="button"
                      variant="yellow"
                      className="w-full sm:w-auto"
                      disabled={pendingItemId === item.id}
                      onClick={() => void applyCoupon(item.id)}
                    >
                      <TicketPercent aria-hidden="true" className="h-4 w-4" />
                      Áp dụng
                    </Button>
                  </div>
                  {item.coupon ? (
                    <div
                      className={`mt-3 border-2 border-black p-3 shadow-brutal-sm ${item.couponError ? "bg-punch" : "bg-acid"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-black">{item.coupon.code}</p>
                          <p className="text-sm font-bold">
                            {item.coupon.type === "percent"
                              ? `Giảm ${item.coupon.value}%`
                              : `Giảm ${formatCurrency(item.coupon.value)}`}
                          </p>
                          {item.coupon.type === "percent" &&
                          item.coupon.maxDiscount ? (
                            <p className="text-xs font-bold">
                              Tối đa {formatCurrency(item.coupon.maxDiscount)}
                            </p>
                          ) : null}
                          {item.coupon.minOrderAmount ? (
                            <p className="text-xs font-bold">
                              Đơn tối thiểu{" "}
                              {formatCurrency(item.coupon.minOrderAmount)}
                            </p>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          className="!h-10 px-2"
                          disabled={pendingItemId === item.id}
                          onClick={() => void removeCoupon(item.id)}
                        >
                          <X aria-hidden="true" className="h-4 w-4" /> Xóa mã
                        </Button>
                      </div>
                      {item.couponError ? (
                        <p className="mt-2 text-sm font-black" role="alert">
                          {item.couponError}
                        </p>
                      ) : (
                        <dl className="mt-3 grid gap-1 text-sm font-bold">
                          <div className="flex justify-between gap-3">
                            <dt>Giá gốc</dt>
                            <dd>{formatCurrency(item.originalPrice)}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt>Giảm</dt>
                            <dd>-{formatCurrency(item.discountAmount)}</dd>
                          </div>
                          <div className="flex justify-between gap-3 border-t-2 border-black pt-1 font-black">
                            <dt>Thành tiền</dt>
                            <dd>{formatCurrency(item.lineTotal)}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 neo-card-title flex items-center gap-1">
              <Receipt aria-hidden="true" />
              Chi tiết đơn hàng
            </h2>
            <div className="mt-4 flex justify-between text-sm font-black uppercase">
              <span>Số sản phẩm</span>
              <span>{cart.items.length}/{cart.maxItems ?? 50}</span>
            </div>
            <div className="mt-3 flex min-w-0 justify-between gap-3 font-black">
              <span>Tạm tính</span>
              <span
                className="min-w-0 break-words text-right tracking-tight tabular-nums"
                title={formatCurrency(cart.subtotal)}
              >
                {formatCurrency(cart.subtotal)}
              </span>
            </div>
            <div className="mt-2 flex min-w-0 justify-between gap-3 font-black text-punch">
              <span>Giảm giá</span>
              <span>-{formatCurrency(cart.discountTotal)}</span>
            </div>
            <div className="mt-3 flex min-w-0 justify-between gap-3 border-t-2 border-black pt-3 text-lg font-black sm:text-xl">
              <span>{VI.CART.CART_TOTAL}</span>
              <span
                className="text-right tabular-nums"
                title={formatCurrency(cart.total)}
              >
                {formatCurrency(cart.total)}
              </span>
            </div>
            <Link
              href="/checkout"
              className={buttonClassName("pink", "mt-5 w-full")}
            >
              <ShoppingCart aria-hidden="true" size={18} />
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
