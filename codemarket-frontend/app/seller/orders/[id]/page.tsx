"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { buttonClassName } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { SellerOrder } from "@/types/seller";

const timelineLabels: Record<string, string> = {
  order_created: "Đơn hàng được tạo",
  order_paid: "Đơn hàng đã thanh toán",
  transaction_sale: "Ghi nhận doanh thu seller",
  transaction_refund: "Ghi nhận bút toán hoàn tiền",
  seller_transaction_released: "Doanh thu được giải phóng",
  refund_requested: "Yêu cầu hoàn tiền",
  refund_completed: "Hoàn tiền hoàn tất",
  dispute_created: "Mở tranh chấp",
  dispute_resolved: "Tranh chấp đã xử lý",
};

function formatDate(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN");
}

function versionLabel(version?: { version: string | null } | null) {
  return version?.version ? `v${version.version}` : "Không có snapshot";
}

export default function SellerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;
  const [order, setOrder] = useState<SellerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!orderId) return;

    async function load() {
      setLoading(true);
      setMessage("");
      try {
        setOrder(await sellerApi.getOrder(orderId));
      } catch (error) {
        setOrder(null);
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải chi tiết đơn hàng.",
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [orderId]);

  const refunds =
    order?.items.flatMap((item) =>
      item.refund ? [{ ...item.refund, productTitle: item.productTitle }] : [],
    ) ?? [];

  return (
    <div className="space-y-6">
      <header className="neo-panel flex flex-col gap-4 bg-paper p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <p className="text-sm font-black uppercase text-black">Đơn hàng người bán</p>
          <h1 className="mt-2 neo-page-title">Chi tiết đơn hàng</h1>
        </div>
        <Link
          href="/seller/orders"
          className={buttonClassName("secondary", "h-10 self-start sm:self-auto")}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
          Quay lại danh sách
        </Link>
      </header>

      {loading ? (
        <div className="neo-card bg-white p-6 font-black uppercase">Đang tải đơn hàng...</div>
      ) : null}

      {!loading && !order ? (
        <ErrorState message="Không thể tải chi tiết đơn hàng. Vui lòng thử lại." />
      ) : null}

      {order ? (
        <div className="space-y-6">
          <section className="neo-card bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 border-b-2 border-black pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-black uppercase tracking-wide text-muted">Mã đơn hàng</p>
                <h2 className="mt-1 break-words text-2xl font-black uppercase text-black sm:text-3xl">{order.orderNumber}</h2>
                <p className="mt-2 break-words text-sm font-semibold text-muted">
                  {order.user?.fullName || order.user?.email || "Người mua"}
                  {order.user?.fullName && order.user?.email ? ` · ${order.user.email}` : ""}
                </p>
              </div>
              <StatusBadge value={order.status} domain="order" size="md" />
            </div>

            <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Summary label="Ngày tạo" value={formatDate(order.createdAt)} />
              <Summary label="Thanh toán" value={formatDate(order.paidAt)} />
              <Summary label="Sản phẩm của shop" value={formatCurrency(order.total)} />
              <Summary label="Số mặt hàng" value={String(order.items.length)} />
            </dl>
          </section>

          <section className="neo-card bg-white p-5 sm:p-6">
            <SectionTitle title="Sản phẩm thuộc shop" />
            <div className="mt-4 grid gap-4">
              {order.items.map((item) => (
                <article key={item.id} className="border-2 border-black bg-paper p-4 shadow-brutal-sm">
                  <div className="flex flex-col gap-3 border-b-2 border-black pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="break-words font-black text-black">{item.productTitle}</h3>
                      <p className="mt-1 break-all text-xs font-semibold text-muted">{item.productSlug}</p>
                    </div>
                    <p className="shrink-0 text-lg font-black text-black">{formatCurrency(item.totalPrice)}</p>
                  </div>

                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <Summary label="Số lượng" value={`×${item.quantity}`} />
                    <Summary label="Đơn giá snapshot" value={formatCurrency(item.unitPrice)} />
                    <Summary label="Phiên bản đã mua" value={versionLabel(item.purchasedVersion)} />
                    <Summary label="Phiên bản hiện tại" value={versionLabel(item.currentVersion)} />
                  </dl>
                </article>
              ))}
            </div>
          </section>

          <section className="neo-card bg-white p-5 sm:p-6">
            <SectionTitle title="Tài chính của shop" />
            {order.sellerFinance ? (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <Metric label="Gross" value={formatCurrency(order.sellerFinance.grossAmount)} />
                  <Metric label="Phí nền tảng" value={formatCurrency(order.sellerFinance.platformFee)} />
                  <Metric label="Net seller" value={formatCurrency(order.sellerFinance.netAmount)} />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="text-sm font-black uppercase">Trạng thái bút toán</span>
                  <StatusBadge value={order.sellerFinance.status} domain="seller_transaction" />
                </div>
              </>
            ) : (
              <p className="mt-4 border-2 border-black bg-acid p-4 text-sm font-bold text-black">
                Chưa có bút toán seller được ghi nhận cho đơn này. Không suy diễn số tiền net từ dữ liệu hiển thị.
              </p>
            )}
          </section>

          {order.timeline?.length ? (
            <section className="neo-card bg-white p-5 sm:p-6">
              <SectionTitle title="Dòng thời gian" />
              <ol className="mt-4 grid gap-3">
                {order.timeline.map((event, index) => (
                  <li key={`${event.key}-${event.at}-${index}`} className="flex gap-3 border-l-4 border-black pl-4">
                    <div>
                      <p className="font-black text-black">{timelineLabels[event.key] ?? "Cập nhật đơn hàng"}</p>
                      <p className="text-sm font-semibold text-muted">{formatDate(event.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {refunds.length || order.disputes?.length ? (
            <section className="neo-card bg-white p-5 sm:p-6">
              <SectionTitle title="Xử lý sau bán" />
              {refunds.length ? (
                <div className="mt-4 grid gap-3">
                  {refunds.map((refund) => (
                    <div key={refund.id} className="border-2 border-black bg-paper p-4 shadow-brutal-sm">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-black text-black">{refund.productTitle}</p>
                          <p className="text-sm font-semibold text-muted">{formatCurrency(refund.amount)} · yêu cầu {formatDate(refund.requestedAt)}</p>
                        </div>
                        <StatusBadge value={refund.status} domain="refund" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {order.disputes?.length ? (
                <div className="mt-4 grid gap-3">
                  {order.disputes.map((dispute) => (
                    <div key={dispute.id} className="flex flex-col gap-3 border-2 border-black bg-paper p-4 shadow-brutal-sm sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-black text-black">Tranh chấp sản phẩm</p>
                        <p className="text-sm font-semibold text-muted">Mở ngày {formatDate(dispute.createdAt)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <StatusBadge value={dispute.status} domain="dispute" />
                        <Link href={`/seller/disputes/${dispute.id}`} className={buttonClassName("secondary", "h-10")}>
                          Mở tranh chấp
                          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Link href="/seller/orders" className={buttonClassName("secondary", "h-10")}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              Quay lại danh sách
            </Link>
          </div>
        </div>
      ) : null}

      <Toast message={message} type="error" />
    </div>
  );
}

function SectionTitle({ title }: { title: string }) {
  return <h2 className="text-xl font-black uppercase text-black">{title}</h2>;
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-black uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 break-words font-black text-black">{value}</dd>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-2 border-black bg-paper p-4 shadow-brutal-sm">
      <p className="text-xs font-black uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words text-xl font-black text-black">{value}</p>
    </div>
  );
}
