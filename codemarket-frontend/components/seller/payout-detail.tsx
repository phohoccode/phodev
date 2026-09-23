"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Eye,
  FileCheck,
  FileText,
  ImageIcon,
  Landmark,
  Loader2,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { ImageViewerDialog } from "@/components/ui/image-viewer-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import {
  ApiError,
  apiRequest,
  authenticatedFetch,
  getUserFacingErrorMessage,
} from "@/lib/api";
import { PUBLIC_API_BASE_URL } from "@/lib/constants";
import { formatCurrency, formatFileSize } from "@/lib/utils";
import type { PayoutRequest, PayoutRequestStatus } from "@/types/seller";

const EMPTY_VALUE = "Chưa có thông tin";
const PAYOUT_PROOF_MAX_BYTES = 10 * 1024 * 1024;
const payoutDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type Action = "approve" | "reject" | "paid" | "issue" | "resolve";
type ToastType = "success" | "error" | "warning" | "info";
type TimelineTone = "complete" | "current" | "upcoming" | "rejected";

const titles: Record<Action, string> = {
  approve: "Duyệt yêu cầu rút tiền",
  reject: "Từ chối yêu cầu rút tiền",
  paid: "Xác nhận đã thanh toán",
  issue: "Báo cáo chưa nhận được tiền",
  resolve: "Xác nhận đã xử lý",
};

function formatPayoutDate(value?: string | null) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? ""
    : payoutDateFormatter.format(parsed);
}

function proofTypeLabel(mimeType?: string | null, originalName?: string) {
  const extension = originalName?.split(".").pop()?.toUpperCase();
  if (mimeType === "application/pdf" || extension === "PDF") return "PDF";
  if (mimeType?.startsWith("image/") && extension) return extension;
  if (mimeType?.startsWith("image/")) return "ẢNH";
  return extension || "TỆP";
}

function SectionCard({
  title,
  description,
  icon: Icon,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`neo-card min-w-0 bg-white p-5 ${className}`.trim()}>
      <div className="flex min-w-0 items-start gap-3 border-b-2 border-black/15 pb-3">
        {Icon ? (
          <span className="grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-paper shadow-brutal-sm">
            <Icon aria-hidden="true" className="h-4 w-4" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="break-words text-lg font-black uppercase leading-tight sm:text-xl">
            {title}
          </h2>
          {description ? (
            <p className="mt-1 break-words text-sm font-semibold text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

function DetailRow({
  label,
  value,
  action,
}: {
  label: string;
  value: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1 border-b-2 border-black/10 py-3 last:border-b-0 sm:grid-cols-[minmax(8rem,0.7fr)_minmax(0,1.3fr)] sm:items-center sm:gap-4">
      <dt className="text-xs font-black uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="flex min-w-0 items-center justify-between gap-3 break-words font-bold text-black">
        <span className="min-w-0 break-words">{value}</span>
        {action ? <span className="shrink-0">{action}</span> : null}
      </dd>
    </div>
  );
}

function PayoutTimeline({ payout }: { payout: PayoutRequest }) {
  const entries: Array<{
    label: string;
    date?: string | null;
    detail?: string;
    tone: TimelineTone;
  }> = [
    {
      label: "Đã gửi yêu cầu",
      date: payout.requestedAt,
      tone: "complete",
    },
  ];

  if (payout.status === "rejected") {
    if (payout.approvedAt) {
      entries.push({
        label: "Đã duyệt",
        date: payout.approvedAt,
        tone: "complete",
      });
    }
    entries.push({
      label: "Đã từ chối",
      date: payout.rejectedAt,
      detail: payout.sellerVisibleMessage || undefined,
      tone: "rejected",
    });
  } else if (payout.status === "cancelled") {
    entries.push({
      label: "Đã hủy",
      detail: "Yêu cầu này đã kết thúc và không còn action tài chính.",
      tone: "rejected",
    });
  } else {
    entries.push({
      label: payout.approvedAt ? "Đã duyệt" : "Chờ duyệt",
      date: payout.approvedAt,
      detail: payout.approvedAt ? undefined : "Đang chờ quản trị viên xem xét.",
      tone: payout.approvedAt ? "complete" : "current",
    });
    entries.push({
      label: payout.paidAt ? "Đã thanh toán" : "Chờ thanh toán",
      date: payout.paidAt,
      detail: payout.paidAt
        ? undefined
        : payout.status === "approved"
          ? "Yêu cầu đã được duyệt và đang chờ thanh toán."
          : undefined,
      tone: payout.paidAt
        ? "complete"
        : payout.status === "approved"
          ? "current"
          : "upcoming",
    });
  }

  return (
    <ol className="grid gap-0" aria-label="Các bước xử lý yêu cầu rút tiền">
      {entries.map((entry, index) => (
        <li
          key={`${entry.label}-${index}`}
          className="relative flex gap-3 pb-5 last:pb-0"
        >
          {index < entries.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute left-[0.6875rem] top-7 h-[calc(100%-1.25rem)] w-0.5 bg-black/20"
            />
          ) : null}
          <span
            aria-hidden="true"
            className={`relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center border-2 border-black shadow-brutal-sm ${
              entry.tone === "complete"
                ? "bg-grass"
                : entry.tone === "current"
                  ? "bg-acid"
                  : entry.tone === "rejected"
                    ? "bg-punch"
                    : "bg-paper"
            }`}
          >
            {entry.tone === "complete" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : entry.tone === "rejected" ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : (
              <Clock3 className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-black text-black">{entry.label}</p>
            {entry.date ? (
              <p className="mt-1 text-sm font-semibold text-muted">
                {formatPayoutDate(entry.date)}
              </p>
            ) : null}
            {entry.detail ? (
              <p className="mt-1 break-words text-sm font-semibold text-muted">
                {entry.detail}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function StateCallout({ payout }: { payout: PayoutRequest }) {
  const copy: Record<
    PayoutRequestStatus,
    { label: string; className: string }
  > = {
    pending: {
      label: "Đang chờ quản trị viên xem xét.",
      className: "bg-acid/50",
    },
    approved: {
      label: "Yêu cầu đã được duyệt và đang chờ thanh toán.",
      className: "bg-acid/50",
    },
    paid: {
      label: "Yêu cầu đã hoàn tất thanh toán.",
      className: "bg-grass/35",
    },
    rejected: {
      label: payout.sellerVisibleMessage || "Yêu cầu đã bị từ chối.",
      className: "bg-punch/35",
    },
    cancelled: {
      label: "Yêu cầu đã bị hủy.",
      className: "bg-paper",
    },
  };
  const current = copy[payout.status];

  return (
    <p
      className={`mt-4 border-2 border-black p-3 text-sm font-bold leading-6 shadow-brutal-sm ${current.className}`}
    >
      {current.label}
    </p>
  );
}

function PayoutDetailSkeleton() {
  return (
    <div
      className="grid min-w-0 gap-5"
      role="status"
      aria-busy="true"
      aria-label="Đang tải yêu cầu rút tiền"
    >
      <div className="neo-panel grid min-w-0 gap-4 bg-paper p-5 sm:p-6">
        <div className="h-4 w-36 animate-pulse bg-black/15" />
        <div className="h-10 w-64 max-w-full animate-pulse bg-black/15" />
        <div className="h-4 w-48 max-w-full animate-pulse bg-black/15" />
      </div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        {["h-48", "h-56", "h-52", "h-44"].map((height) => (
          <div
            key={height}
            className={`neo-card ${height} animate-pulse bg-white p-5`}
          >
            <div className="h-5 w-48 max-w-full bg-black/15" />
            <div className="mt-6 h-4 w-full bg-black/10" />
            <div className="mt-3 h-4 w-4/5 bg-black/10" />
            <div className="mt-3 h-4 w-3/5 bg-black/10" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PayoutDetail({ admin = false }: { admin?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const base = `/${admin ? "admin" : "seller"}/payouts/${id}`;
  const [payout, setPayout] = useState<PayoutRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [proofPreviewLoading, setProofPreviewLoading] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState("");
  const [proofViewerOpen, setProofViewerOpen] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [proofError, setProofError] = useState("");
  const [noteError, setNoteError] = useState("");
  const [toast, setToast] = useState<{ message: string; type: ToastType }>({
    message: "",
    type: "info",
  });
  const busy = useRef(false);
  const toastTimeout = useRef<number | null>(null);

  function showToast(message: string, type: ToastType) {
    if (toastTimeout.current !== null)
      window.clearTimeout(toastTimeout.current);
    setToast({ message, type });
    toastTimeout.current = window.setTimeout(() => {
      setToast({ message: "", type: "info" });
      toastTimeout.current = null;
    }, 3200);
  }

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      setPayout(await apiRequest<PayoutRequest>(base));
    } catch (loadFailure) {
      setLoadError(
        loadFailure instanceof ApiError && loadFailure.status === 404
          ? "Không tìm thấy yêu cầu rút tiền."
          : getUserFacingErrorMessage(
              loadFailure,
              "Không thể tải yêu cầu rút tiền.",
            ),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      if (toastTimeout.current !== null)
        window.clearTimeout(toastTimeout.current);
    };
  }, [base]);

  useEffect(() => {
    if (!proof?.type.startsWith("image/")) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(proof);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  function open(next: Action) {
    setReferenceError("");
    setProofError("");
    setNoteError("");
    setNote("");
    setReference("");
    setProof(null);
    setAction(next);
  }

  async function submit() {
    if (!action || busy.current) return;
    const nextReferenceError =
      action === "paid" && !reference.trim()
        ? "Vui lòng nhập mã tham chiếu giao dịch."
        : "";
    const nextProofError =
      action === "paid" && !proof ? "Vui lòng chọn chứng từ chuyển khoản." : "";
    const nextNoteError =
      ["reject", "issue", "resolve"].includes(action) && !note.trim()
        ? "Vui lòng nhập nội dung trước khi xác nhận."
        : "";
    setReferenceError(nextReferenceError);
    setProofError(nextProofError);
    setNoteError(nextNoteError);
    if (nextReferenceError || nextProofError || nextNoteError) {
      return;
    }

    busy.current = true;
    setSaving(true);
    try {
      let next: PayoutRequest;
      if (action === "paid") {
        next = await adminApi.markPayoutPaid(
          id,
          { payoutReference: reference.trim(), adminNote: note.trim() },
          proof!,
        );
      } else if (action === "approve") {
        next = await adminApi.approvePayout(id);
      } else if (action === "reject") {
        next = await apiRequest<PayoutRequest>(base + "/reject", {
          method: "PATCH",
          body: JSON.stringify({ sellerVisibleMessage: note.trim() }),
        });
      } else {
        next = await apiRequest<PayoutRequest>(
          base + (action === "issue" ? "/issue" : "/issue/resolve"),
          {
            method: action === "issue" ? "POST" : "PATCH",
            body: JSON.stringify({ message: note.trim() }),
          },
        );
      }
      setPayout(next);
      setAction(null);
      showToast(
        action === "paid"
          ? "Đã xác nhận thanh toán yêu cầu rút tiền."
          : "Đã cập nhật yêu cầu rút tiền.",
        "success",
      );
    } catch (failure) {
      showToast(
        getUserFacingErrorMessage(
          failure,
          "Không thể cập nhật yêu cầu. Vui lòng thử lại.",
        ),
        "error",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function download() {
    if (!payout?.paymentProof || downloading) return;
    setDownloading(true);
    try {
      const response = await authenticatedFetch(
        `${PUBLIC_API_BASE_URL}${base}/proofs/${payout.paymentProof.id}`,
      );
      if (!response.ok) throw new Error("Không thể tải chứng từ xuống.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = payout.paymentProof.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      showToast(
        getUserFacingErrorMessage(failure, "Không thể tải chứng từ xuống."),
        "error",
      );
    } finally {
      setDownloading(false);
    }
  }

  async function previewPaymentProof() {
    if (
      !payout?.paymentProof ||
      !payout.paymentProof.mimeType.startsWith("image/") ||
      proofPreviewLoading
    ) {
      return;
    }
    setProofPreviewLoading(true);
    try {
      const response = await authenticatedFetch(
        `${PUBLIC_API_BASE_URL}${base}/proofs/${payout.paymentProof.id}`,
      );
      if (!response.ok) throw new Error("Không thể xem chứng từ.");
      const nextUrl = URL.createObjectURL(await response.blob());
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(nextUrl);
      setProofViewerOpen(true);
    } catch (failure) {
      showToast(
        getUserFacingErrorMessage(failure, "Không thể xem chứng từ."),
        "error",
      );
    } finally {
      setProofPreviewLoading(false);
    }
  }

  function closeProofViewer() {
    setProofViewerOpen(false);
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl("");
    }
  }

  async function copyValue(value: string, label: string) {
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(value);
      showToast(`Đã sao chép ${label}.`, "success");
    } catch {
      showToast("Không thể sao chép. Vui lòng thử lại.", "error");
    }
  }

  if (loading) {
    return <PayoutDetailSkeleton />;
  }

  if (loadError || !payout) {
    return (
      <div className="grid gap-4">
        {admin ? (
          <AdminErrorState
            message={loadError || "Không tìm thấy yêu cầu rút tiền."}
            onRetry={() => void load()}
          />
        ) : (
          <section className="neo-card bg-punch p-5">
            <p className="font-black">
              {loadError || "Không tìm thấy yêu cầu rút tiền."}
            </p>
            <Button
              type="button"
              variant="yellow"
              className="mt-4"
              onClick={() => void load()}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
              Thử lại
            </Button>
          </section>
        )}
      </div>
    );
  }

  const paymentProof = payout.paymentProof;
  const proofIsImage = Boolean(paymentProof?.mimeType.startsWith("image/"));
  const canShowActions =
    (admin && ["pending", "approved"].includes(payout.status)) ||
    (!admin && payout.status === "paid" && !payout.issue);

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={admin ? "/admin/payouts" : "/seller/payouts"}
          className={buttonClassName("secondary", "!h-10 !px-3")}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
          {admin ? "Danh sách rút tiền" : "Danh sách yêu cầu"}
        </Link>
      </div>

      {admin ? (
        <AdminPageHeader
          title="Yêu cầu rút tiền"
          className="mb-0"
          actions={
            <StatusBadge value={payout.status} domain="payout" size="md" />
          }
          description={
            <div className="grid min-w-0 gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                <span className="break-words text-3xl font-black leading-none tracking-tight text-black sm:text-4xl">
                  {formatCurrency(payout.amount)}
                </span>
                {payout.seller ? (
                  <Link
                    href={`/admin/sellers/${payout.seller.id}`}
                    className="inline-flex max-w-full items-center gap-2 break-words font-black underline decoration-2 underline-offset-4"
                  >
                    <UserRound
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="break-words">
                      {payout.seller.shopName}
                    </span>
                  </Link>
                ) : null}
              </div>
              <div className="grid min-w-0 gap-1 text-left sm:grid-cols-2 sm:gap-x-5">
                <span className="break-all font-mono text-sm font-bold text-black">
                  Mã yêu cầu: {payout.id}
                </span>
                <span className="text-sm font-semibold text-muted sm:text-right">
                  Gửi lúc {formatPayoutDate(payout.requestedAt) || EMPTY_VALUE}
                </span>
              </div>
              <StateCallout payout={payout} />
            </div>
          }
        />
      ) : (
        <header className="neo-panel min-w-0 bg-paper p-5 sm:p-6">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-black uppercase tracking-wide text-muted">
                Rút tiền
              </p>
              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-3">
                <h1 className="break-words text-3xl font-black leading-none tracking-tight text-black sm:text-4xl">
                  {formatCurrency(payout.amount)}
                </h1>
                <StatusBadge value={payout.status} domain="payout" size="md" />
              </div>
              <StateCallout payout={payout} />
            </div>
          </div>
        </header>
      )}

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <SectionCard
          title="Các bước xử lý"
          description="Các mốc thời gian lấy từ trạng thái thực tế của yêu cầu."
          icon={Clock3}
          className="order-1"
        >
          <PayoutTimeline payout={payout} />
        </SectionCard>

        <SectionCard
          title="Tài khoản nhận tiền"
          description="Thông tin được lưu tại thời điểm người bán gửi yêu cầu."
          icon={Landmark}
          className="order-2"
        >
          <dl>
            <DetailRow label="Ngân hàng" value={payout.bankName} />
            <DetailRow
              label="Số tài khoản"
              value={
                <span className="break-all">{payout.bankAccountNumber}</span>
              }
              action={
                <Button
                  type="button"
                  variant="secondary"
                  className="!h-9 !px-2 !text-xs"
                  aria-label="Sao chép số tài khoản"
                  onClick={() =>
                    void copyValue(payout.bankAccountNumber, "số tài khoản")
                  }
                >
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  Sao chép
                </Button>
              }
            />
            <DetailRow label="Chủ tài khoản" value={payout.bankAccountName} />
          </dl>
          <p className="mt-3 flex items-start gap-2 border-2 border-black/15 bg-paper p-3 text-sm font-semibold text-muted">
            <Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Thông tin tài khoản được lưu tại thời điểm người bán gửi yêu cầu.
          </p>
        </SectionCard>

        {payout.status === "paid" ? (
          <SectionCard
            title="Thông tin thanh toán"
            description="Thanh toán thủ công đã hoàn tất."
            icon={ReceiptText}
            className="order-3"
          >
            <dl>
              <DetailRow
                label="Thời gian thanh toán"
                value={formatPayoutDate(payout.paidAt) || EMPTY_VALUE}
              />
              <DetailRow
                label="Mã tham chiếu"
                value={
                  <span className="break-all font-mono">
                    {payout.payoutReference || EMPTY_VALUE}
                  </span>
                }
                action={
                  payout.payoutReference ? (
                    <Button
                      type="button"
                      variant="secondary"
                      className="!h-9 !px-2 !text-xs"
                      aria-label="Sao chép mã tham chiếu"
                      onClick={() =>
                        void copyValue(payout.payoutReference!, "mã tham chiếu")
                      }
                    >
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                      Sao chép
                    </Button>
                  ) : null
                }
              />
              {admin ? (
                <DetailRow
                  label="Người xác nhận"
                  value={
                    payout.processedBy?.fullName ||
                    payout.processedBy?.email ||
                    EMPTY_VALUE
                  }
                />
              ) : null}
            </dl>
          </SectionCard>
        ) : null}

        {payout.status === "paid" ? (
          <SectionCard
            title="Chứng từ chuyển khoản"
            description="Chứng từ được bảo vệ và chỉ người có quyền mới có thể xem hoặc tải xuống."
            icon={FileCheck}
            className="order-4"
          >
            {paymentProof ? (
              <div className="min-w-0 border-2 border-black bg-paper p-3 shadow-brutal-sm sm:p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
                    {proofIsImage ? (
                      <ImageIcon aria-hidden="true" className="h-5 w-5" />
                    ) : (
                      <FileText aria-hidden="true" className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="break-words font-black [overflow-wrap:anywhere]"
                      title={paymentProof.originalName}
                    >
                      {paymentProof.originalName}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-muted">
                      {proofTypeLabel(
                        paymentProof.mimeType,
                        paymentProof.originalName,
                      )}{" "}
                      • {formatFileSize(paymentProof.size)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {proofIsImage ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={proofPreviewLoading}
                      onClick={() => void previewPaymentProof()}
                    >
                      {proofPreviewLoading ? (
                        <Loader2
                          aria-hidden="true"
                          className="h-4 w-4 animate-spin"
                        />
                      ) : (
                        <Eye aria-hidden="true" className="h-4 w-4" />
                      )}
                      {proofPreviewLoading ? "Đang mở..." : "Xem chứng từ"}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="yellow"
                    disabled={downloading}
                    className={!proofIsImage ? "sm:col-span-2" : undefined}
                    onClick={() => void download()}
                  >
                    {downloading ? (
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                      />
                    ) : (
                      <Download aria-hidden="true" className="h-4 w-4" />
                    )}
                    {downloading ? "Đang tải..." : "Tải xuống"}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="border-2 border-black/15 bg-paper p-4 text-sm font-semibold text-muted">
                Không có chứng từ được lưu cho giao dịch này.
              </p>
            )}
          </SectionCard>
        ) : null}

        {payout.issue ? (
          <SectionCard
            title="Kiểm tra yêu cầu rút tiền"
            description="Lịch sử hỗ trợ được giữ riêng và không tự động thay đổi trạng thái tài chính."
            icon={TriangleAlert}
            className="order-5"
          >
            <div className="grid min-w-0 gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  value={payout.issue.status}
                  presentation={{
                    label:
                      payout.issue.status === "OPEN"
                        ? "Đang kiểm tra"
                        : "Đã xử lý",
                    variant:
                      payout.issue.status === "OPEN" ? "warning" : "success",
                  }}
                />
                <span className="text-sm font-semibold text-muted">
                  Gửi lúc{" "}
                  {formatPayoutDate(payout.issue.createdAt) || EMPTY_VALUE}
                </span>
              </div>
              <div className="border-2 border-black/15 bg-paper p-3">
                <p className="text-xs font-black uppercase tracking-wide text-muted">
                  Nội dung người bán gửi
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
                  {payout.issue.message}
                </p>
              </div>
              {payout.issue.resolutionNote ? (
                <div className="border-2 border-black/15 bg-grass/20 p-3">
                  <p className="text-xs font-black uppercase tracking-wide text-muted">
                    Kết quả kiểm tra
                  </p>
                  <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
                    {payout.issue.resolutionNote}
                  </p>
                  {payout.issue.resolvedAt ? (
                    <p className="mt-2 text-sm font-semibold text-muted">
                      Hoàn tất lúc {formatPayoutDate(payout.issue.resolvedAt)}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {admin && payout.issue.status === "OPEN" ? (
                <Button type="button" onClick={() => open("resolve")}>
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                  Ghi kết quả kiểm tra
                </Button>
              ) : null}
            </div>
          </SectionCard>
        ) : null}

        {canShowActions ? (
          <SectionCard
            title={admin ? "Thao tác xử lý" : "Hỗ trợ thanh toán"}
            description={
              admin
                ? "Chỉ hiển thị thao tác hợp lệ với trạng thái hiện tại."
                : "Nếu chưa nhận được tiền, hãy gửi yêu cầu để quản trị viên kiểm tra."
            }
            icon={admin ? ShieldCheck : TriangleAlert}
            className="order-6"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {admin && payout.status === "pending" ? (
                <Button type="button" onClick={() => open("approve")}>
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  Duyệt yêu cầu
                </Button>
              ) : null}
              {admin && payout.status === "approved" ? (
                <Button type="button" onClick={() => open("paid")}>
                  <ReceiptText aria-hidden="true" className="h-4 w-4" />
                  Xác nhận đã thanh toán
                </Button>
              ) : null}
              {!admin && payout.status === "paid" && !payout.issue ? (
                <Button
                  type="button"
                  variant="pink"
                  onClick={() => open("issue")}
                >
                  <TriangleAlert aria-hidden="true" className="h-4 w-4" />
                  Tôi chưa nhận được tiền
                </Button>
              ) : null}
              {admin && ["pending", "approved"].includes(payout.status) ? (
                <ActionMenu
                  label={`Thao tác khác cho yêu cầu rút tiền ${payout.id}`}
                  items={[
                    {
                      key: "reject",
                      label: "Từ chối yêu cầu",
                      icon: <XCircle aria-hidden="true" className="h-4 w-4" />,
                      destructive: true,
                      onSelect: () => open("reject"),
                    },
                  ]}
                />
              ) : null}
            </div>
          </SectionCard>
        ) : null}
      </div>

      {admin && payout.adminNote ? (
        <section className="neo-card min-w-0 bg-paper p-5">
          <p className="text-xs font-black uppercase tracking-wide text-muted">
            Ghi chú nội bộ
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
            {payout.adminNote}
          </p>
        </section>
      ) : null}

      <ConfirmDialog
        open={!!action}
        title={action ? titles[action] : ""}
        confirmText={action ? titles[action] : "Xác nhận"}
        description={
          action === "issue"
            ? "Yêu cầu này đã được xác nhận thanh toán. Hãy kiểm tra tài khoản nhận và mô tả vấn đề nếu bạn chưa nhận được tiền."
            : action === "paid"
              ? "Chỉ xác nhận sau khi đã chuyển đúng số tiền đến đúng tài khoản."
              : "Thao tác sẽ được ghi lại trong lịch sử xử lý."
        }
        loading={saving}
        loadingText={action === "paid" ? "Đang xác nhận..." : undefined}
        confirmIcon={
          action === "paid" ? (
            <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
          ) : undefined
        }
        onConfirm={submit}
        onClose={() => {
          if (!saving) setAction(null);
        }}
      >
        <ConfirmationSummary
          items={[
            { label: "Số tiền", value: formatCurrency(payout.amount) },
            { label: "Ngân hàng", value: payout.bankName },
            { label: "Tài khoản", value: payout.bankAccountNumber },
            { label: "Chủ tài khoản", value: payout.bankAccountName },
          ]}
        />
        {action === "paid" ? (
          <div className="mt-4 grid min-w-0 gap-3">
            <div className="grid gap-2">
              <label htmlFor="payout-reference" className="neo-label">
                Mã tham chiếu giao dịch <span aria-hidden="true">*</span>
              </label>
              <Input
                id="payout-reference"
                disabled={saving}
                required
                maxLength={191}
                value={reference}
                placeholder="Nhập mã giao dịch/chuyển khoản"
                aria-invalid={Boolean(referenceError)}
                aria-describedby={
                  referenceError ? "payout-reference-error" : undefined
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                onChange={(event) => {
                  setReference(event.target.value);
                  setReferenceError("");
                }}
              />
              {referenceError ? (
                <p
                  id="payout-reference-error"
                  role="alert"
                  className="text-sm font-bold text-red-700"
                >
                  {referenceError}
                </p>
              ) : null}
            </div>
            <FileUploadField
              label="Chứng từ chuyển khoản"
              required
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              value={proof}
              onChange={(file) => {
                setProof(file);
                setProofError("");
              }}
              error={proofError}
              maxSizeBytes={PAYOUT_PROOF_MAX_BYTES}
              disabled={saving}
              selectLabel="Chọn chứng từ"
              changeLabel="Đổi chứng từ"
              removeLabel="Xóa chứng từ"
              helperText="JPG, JPEG, PNG, WEBP hoặc PDF • tối đa 10 MB"
            />
            <p className="text-sm text-muted">
              Người bán sẽ xem được chứng từ. Chỉ tải biên lai của giao dịch
              này; che thông tin tài khoản người chuyển và thông tin không liên
              quan.
            </p>
            {preview ? (
              <img
                src={preview}
                alt="Xem trước chứng từ chuyển khoản"
                className="max-h-48 max-w-full border-2 border-black object-contain"
              />
            ) : null}
          </div>
        ) : null}
        {action && action !== "approve" ? (
          <div className="mt-4 grid gap-2">
            <label htmlFor="payout-note" className="neo-label">
              {action === "paid"
                ? "Ghi chú quản trị viên"
                : action === "resolve"
                  ? "Kết quả kiểm tra (người bán sẽ xem được)"
                  : action === "reject"
                    ? "Lý do từ chối (người bán sẽ xem được)"
                    : "Mô tả vấn đề (không gửi mật khẩu hoặc thông tin ngân hàng không cần thiết)"}
            </label>
            {action === "paid" ? (
              <p className="text-xs font-semibold text-muted">
                Chỉ dùng nội bộ, không hiển thị cho người bán.
              </p>
            ) : null}
            <Textarea
              id="payout-note"
              disabled={saving}
              maxLength={2000}
              rows={4}
              required={["reject", "issue", "resolve"].includes(action)}
              aria-required={["reject", "issue", "resolve"].includes(action)}
              value={note}
              aria-invalid={Boolean(noteError)}
              aria-describedby={noteError ? "payout-note-error" : undefined}
              onChange={(event) => {
                setNote(event.target.value);
                setNoteError("");
              }}
            />
            {noteError ? (
              <p
                id="payout-note-error"
                role="alert"
                className="text-sm font-bold text-red-700"
              >
                {noteError}
              </p>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>

      <ImageViewerDialog
        open={proofViewerOpen && Boolean(proofPreviewUrl)}
        src={proofPreviewUrl}
        alt={paymentProof?.originalName || "Chứng từ chuyển khoản"}
        title="Xem chứng từ chuyển khoản"
        onClose={closeProofViewer}
        onError={() => showToast("Không thể xem chứng từ.", "error")}
      />
      <Toast message={toast.message} type={toast.type} />
    </div>
  );
}
