"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, RefreshCw, Store } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminSeller } from "@/types/admin";

export default function AdminSellerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [seller, setSeller] = useState<AdminSeller | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSeller(await adminApi.seller(id));
    } catch (loadError) {
      setError(
        getUserFacingErrorMessage(
          loadError,
          "Không thể tải thông tin người bán.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <AdminLoadingState label="ĐANG TẢI NGƯỜI BÁN..." />;
  }

  if (error || !seller) {
    return (
      <section className="neo-card bg-punch p-5">
        <p className="font-black">{error || "Không tìm thấy người bán."}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="yellow" onClick={() => void load()}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Thử lại
          </Button>
          <Link href="/admin/sellers" className={buttonClassName("secondary")}>
            Quay lại người bán
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Chi tiết người bán"
        description="Thông tin quản trị của người bán liên quan đến sản phẩm và tệp nguồn."
        actions={
          <Link href="/admin/sellers" className={buttonClassName("secondary")}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Người bán
          </Link>
        }
      />

      <section className="neo-card bg-white p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Store aria-hidden="true" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-words text-xl font-black uppercase">
                  {seller.shopName}
                </h2>
                <StatusBadge
                  value={seller.status}
                  domain="seller"
                />
              </div>
              <p className="mt-1 break-all font-semibold text-muted">
                /{seller.slug}
              </p>
            </div>
          </div>
          {seller.status === "approved" ? (
            <Link
              href={`/sellers/${seller.slug}`}
              className={buttonClassName("secondary")}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
              Trang công khai
            </Link>
          ) : null}
        </div>

        <dl className="mt-5 grid gap-4 border-t-2 border-black pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Email" value={seller.user.email} breakAll />
          <Detail
            label="Tên tài khoản"
            value={seller.user.fullName ?? seller.user.username ?? "-"}
          />
          <Detail label="Sản phẩm" value={String(seller._count.products)} />
          <Detail label="Lượt bán" value={String(seller._count.orderItems)} />
          <Detail label="Tranh chấp" value={String(seller._count.disputes)} />
          <Detail
            label="Yêu cầu rút tiền"
            value={String(seller._count.payoutRequests)}
          />
          <Detail
            label="Ngày đăng ký"
            value={formatDateTime(seller.createdAt)}
          />
          <Detail label="Cập nhật" value={formatDateTime(seller.updatedAt)} />
        </dl>

        {seller.bio ? (
          <div className="mt-5 border-t-2 border-black pt-5">
            <p className="text-xs font-black uppercase text-muted">
              Giới thiệu
            </p>
            <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
              {seller.bio}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Detail({
  label,
  value,
  breakAll = false,
}: {
  label: string;
  value: string;
  breakAll?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-black uppercase text-muted">{label}</dt>
      <dd
        className={`mt-1 font-bold ${breakAll ? "break-all" : "break-words"}`}
      >
        {value}
      </dd>
    </div>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("vi-VN");
}
