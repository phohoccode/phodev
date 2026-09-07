"use client";

import { Download, FileText, ImageOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { ImageViewerDialog } from "@/components/ui/image-viewer-dialog";
import {
  formatAttachmentSize,
  isImageAttachment,
  loadDisputeAttachment,
} from "@/lib/dispute-attachments";
import type { DisputeAttachment } from "@/types/marketplace";

function AttachmentItem({
  disputeId,
  attachment,
}: {
  disputeId: string;
  attachment: DisputeAttachment;
}) {
  const [objectUrl, setObjectUrl] = useState("");
  const [loading, setLoading] = useState(isImageAttachment(attachment));
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const attachmentId = attachment.id;
  const imageAttachment = isImageAttachment(attachment);

  useEffect(() => {
    if (!imageAttachment) return;
    let active = true;
    let nextObjectUrl = "";

    void loadDisputeAttachment(disputeId, attachmentId)
      .then((blob) => {
        if (!active) return;
        nextObjectUrl = URL.createObjectURL(blob);
        setObjectUrl(nextObjectUrl);
      })
      .catch(() => {
        if (active) setError("Không thể tải tệp đính kèm.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl);
    };
  }, [attachmentId, disputeId, imageAttachment]);

  async function downloadDocument() {
    try {
      setLoading(true);
      setError("");
      const blob = await loadDisputeAttachment(disputeId, attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.originalName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Không thể tải tệp đính kèm.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <li className="w-full min-w-0 max-w-full overflow-hidden border-2 border-black bg-white p-2 shadow-brutal-sm">
      {imageAttachment ? (
        objectUrl ? (
          <button
            type="button"
            aria-label={`Xem ảnh ${attachment.originalName}`}
            className="block w-full min-w-0 max-w-full cursor-zoom-in overflow-hidden border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-acid"
            onClick={() => setViewerOpen(true)}
          >
            <ImageWithLoading
              src={objectUrl}
              alt={attachment.originalName}
              wrapperClassName="h-32 w-full max-w-full overflow-hidden border-2 border-black bg-paper"
              className="block h-full w-full max-w-full object-contain"
              fallbackContent={<ImageOff aria-hidden="true" className="h-6 w-6" />}
              onError={() => setError("Không thể tải tệp đính kèm.")}
            />
          </button>
        ) : (
          <div className="grid h-32 place-items-center border-2 border-black bg-paper px-3 text-center text-sm font-bold">
            {loading ? "Đang tải bằng chứng..." : "Không thể tải tệp đính kèm."}
          </div>
        )
      ) : (
        <button
          type="button"
          disabled={loading}
          onClick={downloadDocument}
          className="flex min-h-20 w-full items-center gap-3 border-2 border-black bg-paper p-3 text-left transition hover:bg-acid disabled:cursor-wait disabled:opacity-60"
        >
          <FileText aria-hidden="true" className="h-8 w-8 shrink-0" />
          <span className="min-w-0 max-w-full flex-1 overflow-hidden">
            <span
              className="block break-words font-black [overflow-wrap:anywhere]"
              title={attachment.originalName}
            >
              {attachment.originalName}
            </span>
            <span className="block text-xs font-semibold text-muted">
              {loading ? "Đang tải..." : formatAttachmentSize(attachment.size)}
            </span>
          </span>
          {loading ? (
            <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin" />
          ) : (
            <Download aria-hidden="true" className="h-5 w-5 shrink-0" />
          )}
        </button>
      )}
      {imageAttachment ? (
        <div className="mt-2 min-w-0 max-w-full overflow-hidden">
          <p
            className="line-clamp-2 break-words text-sm font-black [overflow-wrap:anywhere]"
            title={attachment.originalName}
          >
            {attachment.originalName}
          </p>
          <p className="text-xs font-semibold text-muted">
            {formatAttachmentSize(attachment.size)}
          </p>
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-2 break-words text-xs font-bold text-red-700 [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      ) : null}
      <ImageViewerDialog
        open={viewerOpen && Boolean(objectUrl)}
        src={objectUrl}
        alt={attachment.originalName}
        title="Xem ảnh"
        onClose={() => setViewerOpen(false)}
        onError={() => setError("Không thể tải ảnh đính kèm.")}
      />
    </li>
  );
}

export function DisputeAttachmentList({
  disputeId,
  attachments = [],
}: {
  disputeId: string;
  attachments?: DisputeAttachment[];
}) {
  if (attachments.length === 0) return null;

  return (
    <ul className="mt-3 grid w-full min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
      {attachments.map((attachment) => (
        <AttachmentItem
          key={attachment.id}
          disputeId={disputeId}
          attachment={attachment}
        />
      ))}
    </ul>
  );
}
