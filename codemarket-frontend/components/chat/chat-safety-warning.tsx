"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";

const STORAGE_KEY_PREFIX = "chat-safety-warning-seen";

export function ChatSafetyWarning({
  conversationId,
}: {
  conversationId: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!conversationId) return;

    const storageKey = `${STORAGE_KEY_PREFIX}:${conversationId}`;
    if (sessionStorage.getItem(storageKey) === "true") {
      setOpen(false);
      return;
    }

    setOpen(true);
  }, [conversationId]);

  function close() {
    if (conversationId) {
      sessionStorage.setItem(`${STORAGE_KEY_PREFIX}:${conversationId}`, "true");
    }
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      title="Giao dịch an toàn trên CodeMarket"
      onClose={close}
      size="lg"
    >
      <div className="grid gap-4 text-sm font-semibold leading-6 text-black sm:text-base">
        <p className="font-black text-red-600">
          Mọi hành vi trao đổi thông tin liên hệ hoặc giao dịch ngoài nền tảng
          có thể dẫn đến khóa tài khoản vĩnh viễn theo Điều khoản sử dụng.
        </p>

        <p className="text-sm font-semibold text-muted">
          CodeMarket chỉ hỗ trợ xử lý tranh chấp đối với các đơn hàng được thực
          hiện trên nền tảng.
        </p>

        <div className="grid gap-2 border-2 border-black bg-white p-3 shadow-brutal-sm">
          <p className="font-black uppercase">
            Vì sao nên giao dịch trên nền tảng?
          </p>
          <p>
            Thanh toán qua nền tảng giúp bảo vệ người mua và người bán. Chỉ các
            giao dịch trên CodeMarket mới được hỗ trợ khi xảy ra tranh chấp.
          </p>
          <p>
            Việc trao đổi số điện thoại, Zalo, Facebook, Telegram hoặc thanh
            toán bên ngoài nhằm né phí hoặc tránh hệ thống là hành vi vi phạm.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
