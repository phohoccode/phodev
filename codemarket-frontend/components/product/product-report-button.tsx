"use client";

import { useState } from "react";
import { Flag, Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { ProductReportReason } from "@/types/marketplace";

const reasons: Array<{ value: ProductReportReason; label: string }> = [
  { value: "copyright", label: "Nội dung vi phạm bản quyền" },
  { value: "broken_file", label: "Tệp lỗi/không đúng mô tả" },
  { value: "spam_or_scam", label: "Spam/lừa đảo" },
  { value: "inappropriate", label: "Nội dung không phù hợp" },
  { value: "other", label: "Lý do khác" },
];

export function ProductReportButton({ productId }: { productId: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ProductReportReason>("copyright");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function submit() {
    if (!user) {
      router.push("/login");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      await productReportApi.create(productId, { reason, description });
      setToastType("success");
      setMessage("Đã gửi báo cáo sản phẩm.");
      setOpen(false);
      setDescription("");
    } catch (error) {
      setToastType("error");
      setMessage(getUserFacingErrorMessage(error, "Không thể gửi báo cáo."));
    } finally {
      setLoading(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <div className="relative z-[9999]">
      <Button type="button" variant="secondary" className="mt-3 w-full" onClick={() => setOpen(true)}>
        <Flag aria-hidden="true" className="h-4 w-4" />
        Báo cáo sản phẩm
      </Button>
      <Dialog open={open} title="Báo cáo sản phẩm" onClose={() => setOpen(false)}>
        <div className="grid gap-4">
          <label className="grid gap-2">
            <span className="text-sm font-black uppercase text-black">Lý do</span>
            <select
              value={reason}
              onChange={(event) => setReason(event.target.value as ProductReportReason)}
              className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            >
              {reasons.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2">
            <span className="text-sm font-black uppercase text-black">Mô tả thêm</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
              placeholder="Mô tả ngắn vấn đề bạn gặp phải"
            />
          </label>
          <Button type="button" variant="pink" onClick={submit} disabled={loading}>
          {loading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Send aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {loading ? "Đang gửi..." : "Gửi báo cáo"}
          </Button>
        </div>
      </Dialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}
