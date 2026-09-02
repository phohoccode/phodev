import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function PaymentQr({
  payload,
  label,
}: {
  payload: string;
  label: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setDataUrl(undefined);
    setFailed(false);
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 560,
      color: { dark: "#111827", light: "#ffffff" },
    }).then(
      (next) => {
        if (active) setDataUrl(next);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [payload]);

  if (failed) {
    return (
      <div className="flex min-h-56 items-center justify-center rounded-mini-md bg-surface-muted p-4 text-center">
        <span className="text-sm leading-relaxed text-muted">
          Không thể hiển thị mã QR. Bạn vẫn có thể mở trang payOS để thanh toán.
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-h-56 items-center justify-center rounded-mini-md bg-white p-4">
      {dataUrl ? (
        <img
          className="h-auto w-full max-w-mini-hero"
          src={dataUrl}
          alt={label}
        />
      ) : (
        <span className="text-sm text-muted">Đang tạo mã QR...</span>
      )}
    </div>
  );
}
