"use client";

import { useEffect, useState } from "react";
import { Pause, Pencil, Play, Plus, TicketPercent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { ProductCoupon, ProductCouponPayload } from "@/types/product";

const blankCoupon = (): ProductCouponPayload => ({
  code: "",
  type: "percent",
  value: 20,
  minOrderAmount: null,
  maxDiscount: null,
  usageLimit: 50,
  perUserLimit: 1,
  startsAt: null,
  endsAt: null,
  isActive: true,
  isPublic: true,
});

export function validateCouponPayload(
  coupon: ProductCouponPayload,
  productPrice: number,
) {
  if (!coupon.code.trim()) return "Mã giảm giá là bắt buộc.";
  if (!/^[A-Z0-9_-]{3,30}$/.test(coupon.code.trim().toUpperCase())) {
    return "Mã giảm giá gồm 3–30 ký tự A–Z, số, gạch ngang hoặc gạch dưới.";
  }
  if (!Number.isFinite(coupon.value) || coupon.value <= 0) {
    return "Mức giảm phải lớn hơn 0.";
  }
  if (coupon.type === "percent" && coupon.value >= 100) {
    return "Mức giảm phần trăm phải nhỏ hơn 100%.";
  }
  if (coupon.type === "fixed" && coupon.value >= productPrice) {
    return "Mức giảm cố định phải nhỏ hơn giá sản phẩm.";
  }
  if (
    coupon.minOrderAmount !== null &&
    coupon.minOrderAmount !== undefined &&
    (!Number.isFinite(coupon.minOrderAmount) || coupon.minOrderAmount < 0)
  ) {
    return "Giá trị đơn hàng tối thiểu không được âm.";
  }
  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
    if (coupon.type !== "percent") {
      return "Mức giảm tối đa chỉ áp dụng cho mã giảm theo phần trăm.";
    }
    if (!Number.isFinite(coupon.maxDiscount) || coupon.maxDiscount <= 0) {
      return "Mức giảm tối đa phải lớn hơn 0.";
    }
  }
  if (!Number.isInteger(coupon.usageLimit) || coupon.usageLimit < 1) {
    return "Giới hạn sử dụng phải ít nhất 1.";
  }
  if (!Number.isInteger(coupon.perUserLimit) || coupon.perUserLimit < 1) {
    return "Giới hạn mỗi tài khoản phải ít nhất 1.";
  }
  if (coupon.perUserLimit > coupon.usageLimit) {
    return "Giới hạn mỗi tài khoản không được vượt quá tổng lượt sử dụng.";
  }
  if (
    coupon.startsAt &&
    coupon.endsAt &&
    new Date(coupon.endsAt) <= new Date(coupon.startsAt)
  ) {
    return "Ngày hết hạn phải sau ngày bắt đầu.";
  }
  return "";
}

export function InitialCouponSection({
  value,
  onChange,
  productPrice,
}: {
  value: ProductCouponPayload | null;
  onChange: (value: ProductCouponPayload | null) => void;
  productPrice: number;
}) {
  const error = value ? validateCouponPayload(value, productPrice) : "";

  return (
    <section className="mt-5 border-2 border-black bg-paper p-4 shadow-brutal-sm sm:p-5">
      <div className="flex gap-3 sm:items-center sm:justify-between">
        <div>
          <p className="neo-label">Mã giảm giá</p>
          <p className="mt-1 text-sm font-semibold text-muted">
            Tạo ưu đãi đầu tiên cùng lúc với sản phẩm.
          </p>
        </div>
        <Switch
          checked={Boolean(value)}
          aria-label="Mã giảm giá"
          onCheckedChange={(checked) => {
            onChange(checked ? blankCoupon() : null);
          }}
        />
      </div>

      {value ? (
        <div className="mt-5">
          <CouponFields value={value} onChange={onChange} />
          {error ? (
            <p
              className="mt-3 border-2 border-black bg-punch p-3 text-sm font-black"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <CouponPreview coupon={value} />
        </div>
      ) : null}
    </section>
  );
}

export function SellerCouponManager({
  productId,
  productPrice,
}: {
  productId: string;
  productPrice: number;
}) {
  const [coupons, setCoupons] = useState<ProductCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProductCouponPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  async function load() {
    setLoading(true);
    try {
      const result = await sellerApi.getCouponsPage(productId, { page, limit: 20 });
      setCoupons(result.items);
      setPage(result.page);
      setTotalPages(result.totalPages);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể tải mã giảm giá.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [productId, page]);

  function edit(coupon: ProductCoupon) {
    setEditingId(coupon.id);
    setDraft({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minOrderAmount: coupon.minOrderAmount,
      maxDiscount: coupon.maxDiscount,
      usageLimit: coupon.usageLimit,
      perUserLimit: coupon.perUserLimit,
      startsAt: coupon.startsAt,
      endsAt: coupon.endsAt,
      isActive: coupon.isActive,
      isPublic: coupon.isPublic,
    });
    setMessage("");
  }

  async function save() {
    if (!draft) return;
    const error = validateCouponPayload(draft, productPrice);
    if (error) {
      setMessage(error);
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const saved = editingId
        ? await sellerApi.updateCoupon(productId, editingId, draft)
        : await sellerApi.createCoupon(productId, draft);
      if (page === 1) {
        setCoupons((current) =>
          editingId
            ? current.map((coupon) => (coupon.id === saved.id ? saved : coupon))
            : [saved, ...current].slice(0, 20),
        );
      }
      if (!editingId && page === 1 && coupons.length >= 20) {
        setTotalPages((current) => current + 1);
      }
      setDraft(null);
      setEditingId(null);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể lưu mã giảm giá.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggle(coupon: ProductCoupon) {
    setMessage("");
    try {
      const saved = coupon.isActive
        ? await sellerApi.disableCoupon(productId, coupon.id)
        : await sellerApi.updateCoupon(productId, coupon.id, {
            isActive: true,
          });
      setCoupons((current) =>
        current.map((item) => (item.id === saved.id ? saved : item)),
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không thể đổi trạng thái mã.",
      );
    }
  }

  return (
    <section className="mt-5 border-2 border-black bg-paper p-4 shadow-brutal-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="neo-label">Mã giảm giá</p>
          <p className="mt-1 text-sm font-semibold text-muted">
            Quản lý nhiều mã dành riêng cho sản phẩm này.
          </p>
        </div>
        <Button
          type="button"
          variant="yellow"
          onClick={() => {
            setEditingId(null);
            setDraft(blankCoupon());
            setMessage("");
          }}
        >
          <Plus className="h-4 w-4" /> Tạo mã
        </Button>
      </div>

      {message ? (
        <p
          className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black"
          role="alert"
        >
          {message}
        </p>
      ) : null}

      {draft ? (
        <div className="mt-4 border-2 border-black bg-white p-4 shadow-brutal-sm">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-black uppercase">
              {editingId ? "Chỉnh sửa mã" : "Tạo mã mới"}
            </h3>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setEditingId(null);
              }}
              className="grid h-10 w-10 place-items-center border-2 border-black bg-paper shadow-brutal-sm"
              aria-label="Đóng biểu mẫu mã giảm giá"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4">
            <CouponFields value={draft} onChange={setDraft} />
            <CouponPreview coupon={draft} />
          </div>
          <Button
            type="button"
            variant="pink"
            className="mt-4 w-full"
            disabled={saving}
            onClick={save}
          >
            {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Tạo mã"}
          </Button>
        </div>
      ) : null}

      {loading ? (
        <p className="mt-4 font-black uppercase">Đang tải...</p>
      ) : null}
      {!loading && coupons.length === 0 ? (
        <p className="mt-4 border-2 border-dashed border-black bg-white p-4 text-sm font-bold text-muted">
          Sản phẩm chưa có mã giảm giá.
        </p>
      ) : null}

      {coupons.length > 0 ? (
        <>
          <div className="mt-4 hidden overflow-hidden border-2 border-black bg-white md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-black bg-acid font-black uppercase">
                <tr>
                  <th className="p-3">Mã</th>
                  <th className="p-3">Giảm</th>
                  <th className="p-3">Đã dùng</th>
                  <th className="p-3">Hết hạn</th>
                  <th className="p-3">Hiển thị</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr
                    key={coupon.id}
                    className="border-b-2 border-black last:border-b-0"
                  >
                    <td className="p-3 font-black">{coupon.code}</td>
                    <td className="p-3 font-bold">{discountLabel(coupon)}</td>
                    <td className="p-3 font-bold tabular-nums">
                      {coupon.usedCount} / {coupon.usageLimit}
                    </td>
                    <td className="p-3 font-bold">
                      {formatDate(coupon.endsAt)}
                    </td>
                    <td className="p-3">
                      <CouponVisibility coupon={coupon} />
                    </td>
                    <td className="p-3">
                      <CouponStatus coupon={coupon} />
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        <ActionButtons
                          coupon={coupon}
                          onEdit={edit}
                          onToggle={toggle}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 md:hidden">
            {coupons.map((coupon) => (
              <article
                key={coupon.id}
                className="border-2 border-black bg-white p-4 shadow-brutal-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="break-all text-lg font-black">{coupon.code}</p>
                  <CouponStatus coupon={coupon} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="font-black uppercase text-muted">Giảm</dt>
                    <dd className="font-black">{discountLabel(coupon)}</dd>
                  </div>
                  <div>
                    <dt className="font-black uppercase text-muted">Đã dùng</dt>
                    <dd className="font-black">
                      {coupon.usedCount} / {coupon.usageLimit}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="font-black uppercase text-muted">Hết hạn</dt>
                    <dd className="font-bold">{formatDate(coupon.endsAt)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="font-black uppercase text-muted">Hiển thị</dt>
                    <dd className="mt-1"><CouponVisibility coupon={coupon} /></dd>
                  </div>
                </dl>
                <UsageProgress coupon={coupon} />
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <ActionButtons
                    coupon={coupon}
                    onEdit={edit}
                    onToggle={toggle}
                    mobile
                  />
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-black pt-3">
              <Button
                type="button"
                variant="secondary"
                disabled={loading || page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Trang trước
              </Button>
              <span className="text-sm font-black">Trang {page}/{totalPages}</span>
              <Button
                type="button"
                variant="secondary"
                disabled={loading || page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Trang sau
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function CouponFields({
  value,
  onChange,
}: {
  value: ProductCouponPayload;
  onChange: (value: ProductCouponPayload) => void;
}) {
  const set = <K extends keyof ProductCouponPayload>(
    key: K,
    next: ProductCouponPayload[K],
  ) => onChange({ ...value, [key]: next });

  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-6">
      <label className="grid min-w-0 gap-2 sm:col-span-3">
        <span className="neo-label">Mã giảm giá</span>
        <Input
          required
          value={value.code}
          maxLength={30}
          placeholder="PHODEV20"
          onChange={(event) => set("code", event.target.value.toUpperCase())}
        />
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-3">
        <span className="neo-label">Loại giảm</span>
        <select
          value={value.type}
          onChange={(event) => {
            const type = event.target.value as ProductCouponPayload["type"];
            onChange({
              ...value,
              type,
              maxDiscount: type === "fixed" ? null : value.maxDiscount,
            });
          }}
          className="h-12 min-w-0 border-2 border-black bg-white px-3 font-black uppercase shadow-brutal-sm outline-none focus:bg-acid"
        >
          <option value="percent">Giảm theo %</option>
          <option value="fixed">Giảm số tiền cố định</option>
        </select>
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-2">
        <span className="neo-label">Đơn hàng tối thiểu (VNĐ)</span>
        <Input
          type="number"
          min={0}
          step={1000}
          value={value.minOrderAmount ?? ""}
          placeholder="Không giới hạn"
          onChange={(event) =>
            set(
              "minOrderAmount",
              event.target.value === "" ? null : Number(event.target.value),
            )
          }
        />
      </label>

      {value.type === "percent" ? (
        <label className="grid min-w-0 gap-2 sm:col-span-2">
          <span className="neo-label">Giảm tối đa (VNĐ)</span>
          <Input
            type="number"
            min={1}
            step={1000}
            value={value.maxDiscount ?? ""}
            placeholder="Không giới hạn"
            onChange={(event) =>
              set(
                "maxDiscount",
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
          />
        </label>
      ) : null}

      <label className="grid min-w-0 gap-2 sm:col-span-2">
        <span className="neo-label">
          Mức giảm ({value.type === "percent" ? "%" : "VNĐ"})
        </span>
        <Input
          type="number"
          min={value.type === "percent" ? 0.01 : 1}
          step={value.type === "percent" ? 0.01 : 1000}
          value={value.value}
          onChange={(event) => set("value", Number(event.target.value))}
        />
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-2">
        <span className="neo-label">Giới hạn lượt sử dụng</span>
        <Input
          type="number"
          min={1}
          step={1}
          value={value.usageLimit}
          onChange={(event) => set("usageLimit", Number(event.target.value))}
        />
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-2">
        <span className="neo-label">Giới hạn mỗi tài khoản</span>
        <Input
          type="number"
          min={1}
          step={1}
          value={value.perUserLimit}
          onChange={(event) => set("perUserLimit", Number(event.target.value))}
        />
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-3">
        <span className="neo-label">Bắt đầu</span>
        <Input
          type="datetime-local"
          value={toLocalDateTime(value.startsAt)}
          onChange={(event) => set("startsAt", toIso(event.target.value))}
        />
      </label>

      <label className="grid min-w-0 gap-2 sm:col-span-3">
        <span className="neo-label">Hết hạn</span>
        <Input
          type="datetime-local"
          value={toLocalDateTime(value.endsAt)}
          onChange={(event) => set("endsAt", toIso(event.target.value))}
        />
      </label>

      <div className="flex gap-3 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:col-span-6 sm:items-center sm:justify-between">
        <div>
          <p className="neo-label">Hiển thị mã công khai</p>
          <p className="mt-1 text-sm font-semibold text-muted">
            Bật: hiện mã trên trang sản phẩm. Tắt: ẩn mã, nhưng người biết mã
            vẫn có thể nhập để sử dụng.
          </p>
        </div>
        <Switch
          checked={value.isPublic ?? true}
          aria-label="Hiển thị mã công khai"
          onCheckedChange={(checked) => set("isPublic", checked)}
        />
      </div>
    </div>
  );
}

function CouponPreview({ coupon }: { coupon: ProductCouponPayload }) {
  return (
    <div className="mt-4 border-2 border-black bg-acid p-4 shadow-brutal-sm">
      <p className="text-xs font-black uppercase">Xem trước</p>
      <div className="mt-2 flex items-start gap-3">
        <TicketPercent className="h-6 w-6 shrink-0" />
        <div className="min-w-0">
          <p className="break-all text-xl font-black">
            {coupon.code || "MÃ CỦA BẠN"}
          </p>
          <p className="mt-1 font-bold">{discountLabel(coupon)}</p>
          <p className="text-sm font-semibold">
            {coupon.isPublic === false
              ? "Ẩn mã · Chỉ người biết mã mới có thể sử dụng"
              : "Hiển thị công khai trên trang sản phẩm"}
          </p>
          {coupon.minOrderAmount ? (
            <p className="text-sm font-semibold">
              Đơn tối thiểu {formatCurrency(coupon.minOrderAmount)}
            </p>
          ) : null}
          <p className="text-sm font-semibold">
            Giới hạn {coupon.usageLimit || 0} lượt · {coupon.perUserLimit || 0}{" "}
            lần/tài khoản
          </p>
          {coupon.endsAt ? (
            <p className="text-sm font-semibold">
              Hết hạn {formatDate(coupon.endsAt)}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CouponStatus({ coupon }: { coupon: ProductCoupon }) {
  const labels: Record<ProductCoupon["status"], string> = {
    ACTIVE: "Hoạt động",
    PAUSED: "Tạm dừng",
    SCHEDULED: "Sắp diễn ra",
    EXPIRED: "Hết hạn",
    SOLD_OUT: "Hết lượt",
  };
  return (
    <span
      className={`inline-flex border-2 border-black px-2 py-1 text-xs font-black uppercase ${coupon.status === "ACTIVE" ? "bg-grass" : coupon.status === "SCHEDULED" ? "bg-cyber" : "bg-paper"}`}
    >
      {labels[coupon.status] ?? "Chưa xác định"}
    </span>
  );
}

function CouponVisibility({ coupon }: { coupon: ProductCoupon }) {
  return (
    <span
      className={`inline-flex border-2 border-black px-2 py-1 text-xs font-black uppercase ${coupon.isPublic ? "bg-cyber" : "bg-paper"}`}
    >
      {coupon.isPublic ? "Công khai" : "Ẩn mã"}
    </span>
  );
}

function UsageProgress({ coupon }: { coupon: ProductCoupon }) {
  const percent =
    coupon.usageLimit > 0
      ? Math.min(100, Math.round((coupon.usedCount / coupon.usageLimit) * 100))
      : 0;
  return (
    <div className="mt-3" aria-label={`Đã dùng ${percent}%`}>
      <div className="h-3 overflow-hidden border-2 border-black bg-paper">
        <div className="h-full bg-punch" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs font-black">{percent}% đã dùng</p>
    </div>
  );
}

function ActionButtons({
  coupon,
  onEdit,
  onToggle,
  mobile = false,
}: {
  coupon: ProductCoupon;
  onEdit: (coupon: ProductCoupon) => void;
  onToggle: (coupon: ProductCoupon) => void;
  mobile?: boolean;
}) {
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className={mobile ? "w-full !h-10" : "!h-10 px-2"}
        onClick={() => onEdit(coupon)}
        aria-label={`Chỉnh sửa mã ${coupon.code}`}
      >
        <Pencil className="h-4 w-4" />
        {mobile ? "Chỉnh sửa" : null}
      </Button>
      <Button
        type="button"
        variant={coupon.isActive ? "ghost" : "yellow"}
        className={mobile ? "w-full !h-10" : "!h-10 px-2"}
        onClick={() => onToggle(coupon)}
        aria-label={`${coupon.isActive ? "Tạm dừng" : "Kích hoạt"} mã ${coupon.code}`}
      >
        {coupon.isActive ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4" />
        )}
        {mobile ? (coupon.isActive ? "Tạm dừng" : "Kích hoạt") : null}
      </Button>
    </>
  );
}

function discountLabel(
  coupon: Pick<ProductCouponPayload, "type" | "value" | "maxDiscount">,
) {
  if (coupon.type === "fixed") return `Giảm ${formatCurrency(coupon.value)}`;
  return `Giảm ${coupon.value}%${coupon.maxDiscount ? `, tối đa ${formatCurrency(coupon.maxDiscount)}` : ""}`;
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "Không giới hạn";
}

function toLocalDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}
