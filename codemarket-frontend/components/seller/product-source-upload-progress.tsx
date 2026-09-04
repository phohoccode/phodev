import type { ProductSourceUploadProgress } from "@/lib/seller";
import { formatFileSize } from "@/lib/utils";

export function ProductSourceUploadProgressView({
  fileName,
  progress,
}: {
  fileName: string;
  progress: ProductSourceUploadProgress;
}) {
  const label =
    progress.stage === "preparing"
      ? "Đang chuẩn bị tải lên..."
      : progress.stage === "finalizing"
        ? "Đang xác minh và hoàn tất..."
        : `Đang tải tệp... ${progress.percent}%`;

  return (
    <div className="border-2 border-black bg-paper p-3" aria-live="polite">
      <p className="break-all text-sm font-black" title={fileName}>
        {fileName}
      </p>
      <p className="mt-2 text-sm font-bold">{label}</p>
      <div
        className="mt-2 h-4 overflow-hidden border-2 border-black bg-white"
        role="progressbar"
        aria-label="Tiến độ tải tệp nguồn"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
      >
        <div
          className="h-full bg-acid transition-[width] duration-150"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <p className="mt-2 text-xs font-bold text-muted">
        {formatFileSize(progress.uploadedBytes)} /{" "}
        {formatFileSize(progress.totalBytes)}
      </p>
    </div>
  );
}
