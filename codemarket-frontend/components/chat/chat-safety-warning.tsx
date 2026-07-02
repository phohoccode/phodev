"use client";

import { AlertTriangle, ChevronDown, ChevronUp, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

const STORAGE_KEY = "chat-warning-hidden";

export function ChatSafetyWarning() {
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    setHidden(localStorage.getItem(STORAGE_KEY) === "true");
    setReady(true);
  }, []);

  function collapse() {
    localStorage.setItem(STORAGE_KEY, "true");
    setHidden(true);
  }

  function expand() {
    localStorage.setItem(STORAGE_KEY, "false");
    setHidden(false);
  }

  if (!ready) return null;

  if (hidden) {
    return (
      <div className="border-t-2 border-black bg-paper px-3 py-2 sm:px-4">
        <button
          type="button"
          className="inline-flex items-center gap-2 border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:bg-acid"
          onClick={expand}
        >
          <ChevronUp className="h-4 w-4" />
          Hiện cảnh báo giao dịch an toàn
        </button>
      </div>
    );
  }

  return (
    <>
      <section className="border-t-2 border-black bg-paper px-3 py-2 sm:px-4">
        <div className="border-2 border-black bg-acid/70 p-3 shadow-[3px_3px_0_#000] sm:p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-xs font-black uppercase text-black sm:text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Giao dịch an toàn
              </h3>
              <p className="mt-2 text-xs font-bold leading-5 text-black sm:text-sm">
                Để đảm bảo quyền lợi của cả người mua và người bán, vui lòng
                trao đổi và thanh toán trực tiếp trên CodeMarket. Các giao dịch
                ngoài nền tảng sẽ không được bảo vệ.
              </p>
              <p className="mt-1 text-xs font-black leading-5 text-red-500 sm:text-sm">
                Mọi hành vi trao đổi thông tin liên hệ hoặc giao dịch ngoài nền
                tảng có thể dẫn đến khóa tài khoản vĩnh viễn theo Điều khoản sử
                dụng.
              </p>
              <p className="mt-1 text-[11px] font-semibold leading-5 text-muted sm:text-xs">
                CodeMarket chỉ hỗ trợ xử lý tranh chấp đối với các đơn hàng được
                thực hiện trên nền tảng.
              </p>
            </div>
            <button
              type="button"
              className="grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-surface"
              onClick={collapse}
              aria-label="Ẩn cảnh báo"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-2 border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:bg-surface"
            onClick={() => setDetailsOpen(true)}
          >
            <Info className="h-4 w-4" />
            Tìm hiểu thêm
          </button>
        </div>
      </section>

      <Dialog
        open={detailsOpen}
        title="Giao dịch an toàn trên CodeMarket"
        onClose={() => setDetailsOpen(false)}
      >
        <div className="grid gap-3 text-sm font-semibold leading-6 text-black">
          <p>Thanh toán qua nền tảng giúp bảo vệ người mua và người bán.</p>
          <p>
            Chỉ các giao dịch trên CodeMarket mới được hỗ trợ khi xảy ra tranh
            chấp.
          </p>
          <p>
            Việc trao đổi số điện thoại, Zalo, Facebook, Telegram hoặc thanh
            toán bên ngoài nhằm né phí hoặc tránh hệ thống là hành vi vi phạm.
          </p>
          <p className="font-black">
            Tài khoản có dấu hiệu giao dịch ngoài nền tảng có thể bị khóa tạm
            thời hoặc vĩnh viễn tùy theo mức độ vi phạm.
          </p>
        </div>
      </Dialog>
    </>
  );
}
