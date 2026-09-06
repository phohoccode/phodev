"use client";

import { Copy, ExternalLink, Send } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { TELEGRAM_SUPPORT } from "@/lib/constants";

interface ContactAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ContactAdminDialog({
  open,
  onOpenChange,
}: ContactAdminDialogProps) {
  const descriptionId = useId();
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  async function copyUsername() {
    if (!TELEGRAM_SUPPORT) return;

    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(TELEGRAM_SUPPORT.displayUsername);
      setToast({ message: "Đã sao chép Telegram.", type: "success" });
    } catch {
      setToast({
        message: "Không thể sao chép Telegram. Vui lòng thử lại.",
        type: "error",
      });
    }
  }

  return (
    <>
      <Dialog
        open={open}
        title="Liên hệ quản trị viên"
        size="md"
        onClose={() => onOpenChange(false)}
        closeOnBackdrop
        closeOnEscape
        lockBodyScroll
        hideFooter
        descriptionId={descriptionId}
      >
        <div className="grid gap-5">
          <p
            id={descriptionId}
            className="text-sm font-semibold leading-6 text-muted"
          >
            Bạn cần hỗ trợ về tài khoản, đơn hàng hoặc giao dịch? Hãy liên hệ
            đội ngũ PHODEV.STORE qua Telegram để được hỗ trợ.
          </p>

          {TELEGRAM_SUPPORT ? (
            <div className="border-2 border-black bg-paper p-4 shadow-brutal-sm">
              <p className="flex items-center gap-2 text-xs font-black uppercase text-muted">
                <Send aria-hidden="true" className="h-4 w-4 text-black" />
                Telegram
              </p>
              <p className="mt-2 break-all text-lg font-black text-black sm:text-xl">
                {TELEGRAM_SUPPORT.displayUsername}
              </p>
            </div>
          ) : (
            <p className="border-2 border-black bg-acid p-4 text-sm font-black leading-6 text-black">
              Telegram support chưa được cấu hình. Vui lòng thử lại sau.
            </p>
          )}

          {TELEGRAM_SUPPORT ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Button type="button" variant="secondary" onClick={() => void copyUsername()}>
                <Copy aria-hidden="true" className="h-4 w-4" />
                Sao chép username
              </Button>
              <a
                href={TELEGRAM_SUPPORT.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClassName("yellow", "w-full")}
              >
                Mở Telegram
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
          ) : null}
        </div>
      </Dialog>
      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </>
  );
}
