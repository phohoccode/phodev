"use client";
import {
  CheckCircle2,
  Download,
  Loader2,
  ReceiptText,
  ShieldCheck,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { apiRequest, authenticatedFetch } from "@/lib/api";
import { API_BASE_URL } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { PayoutRequest } from "@/types/seller";

const date = (value?: string | null) =>
  value ? new Date(value).toLocaleString("vi-VN") : "Chưa có thông tin";
type Action = "approve" | "reject" | "paid" | "issue" | "resolve";
type ToastType = "success" | "error" | "warning" | "info";
const titles = {
  approve: "Duyệt yêu cầu rút tiền",
  reject: "Từ chối yêu cầu rút tiền",
  paid: "Xác nhận đã thanh toán",
  issue: "Yêu cầu đối soát",
  resolve: "Hoàn tất đối soát",
};

export function PayoutDetail({ admin = false }: { admin?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const base = `/${admin ? "admin" : "seller"}/payouts/${id}`;
  const [payout, setPayout] = useState<PayoutRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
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
    if (toastTimeout.current !== null) {
      window.clearTimeout(toastTimeout.current);
    }
    setToast({ message, type });
    toastTimeout.current = window.setTimeout(() => {
      setToast({ message: "", type: "info" });
      toastTimeout.current = null;
    }, 3200);
  }

  useEffect(() => {
    return () => {
      if (toastTimeout.current !== null) {
        window.clearTimeout(toastTimeout.current);
      }
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<PayoutRequest>(base)
      .then((p) => {
        if (active) setPayout(p);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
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
  function open(next: Action) {
    setError("");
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
      action === "paid" && !proof
        ? "Vui lòng chọn chứng từ chuyển khoản."
        : "";
    const nextNoteError =
      ["reject", "issue", "resolve"].includes(action) && !note.trim()
        ? "Vui lòng nhập nội dung trước khi xác nhận."
        : "";
    setReferenceError(nextReferenceError);
    setProofError(nextProofError);
    setNoteError(nextNoteError);
    if (nextReferenceError || nextProofError || nextNoteError) {
      setError("");
      return;
    }

    busy.current = true;
    setSaving(true);
    setError("");
    try {
      let next: PayoutRequest;
      if (action === "paid")
        next = await adminApi.markPayoutPaid(
          id,
          { payoutReference: reference.trim(), adminNote: note.trim() },
          proof!,
        );
      else if (action === "approve") next = await adminApi.approvePayout(id);
      else if (action === "reject")
        next = await apiRequest<PayoutRequest>(base + "/reject", {
          method: "PATCH",
          body: JSON.stringify({ sellerVisibleMessage: note.trim() }),
        });
      else
        next = await apiRequest<PayoutRequest>(
          base + (action === "issue" ? "/issue" : "/issue/resolve"),
          {
            method: action === "issue" ? "POST" : "PATCH",
            body: JSON.stringify({ message: note.trim() }),
          },
        );
      setPayout(next);
      setAction(null);
      if (action === "paid") {
        showToast("Đã xác nhận thanh toán yêu cầu rút tiền.", "success");
      }
    } catch (e) {
      showToast(
        e instanceof Error
          ? e.message
          : "Không thể cập nhật yêu cầu. Vui lòng thử lại.",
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
    setError("");
    try {
      const response = await authenticatedFetch(
        API_BASE_URL + base + "/proofs/" + payout.paymentProof.id,
      );
      if (!response.ok)
        throw new Error("Không thể tải chứng từ. Vui lòng thử lại.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = payout.paymentProof.originalName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Không thể tải chứng từ.";
      setError(message);
      showToast(message, "error");
    } finally {
      setDownloading(false);
    }
  }
  if (loading)
    return (
      <div className="neo-card animate-pulse bg-paper p-6" role="status">
        Đang tải yêu cầu rút tiền...
      </div>
    );
  if (!payout)
    return <p role="alert">{error || "Không tìm thấy yêu cầu rút tiền."}</p>;
  return (
    <div className="grid min-w-0 gap-5">
      <section className="neo-panel min-w-0 bg-paper p-5">
        <StatusBadge value={payout.status} domain="payout" />
        <h1 className="neo-page-title mt-3">{formatCurrency(payout.amount)}</h1>
        {admin && (
          <p className="break-words font-bold">{payout.seller?.shopName}</p>
        )}
      </section>
      <section className="neo-card grid min-w-0 gap-3 bg-white p-5 font-semibold">
        <h2 className="neo-card-title">Tài khoản nhận tiền</h2>
        <p className="break-words">Ngân hàng: {payout.bankName}</p>
        <p className="break-all">Số tài khoản: {payout.bankAccountNumber}</p>
        <p className="break-words">Chủ tài khoản: {payout.bankAccountName}</p>
        <p className="text-sm text-muted">
          Thông tin nhận tiền được lưu tại thời điểm gửi yêu cầu.
        </p>
        <p>Đã gửi yêu cầu: {date(payout.requestedAt)}</p>
        {payout.approvedAt && <p>Đã duyệt: {date(payout.approvedAt)}</p>}
        {payout.rejectedAt && <p>Đã từ chối: {date(payout.rejectedAt)}</p>}
        {payout.sellerVisibleMessage && (
          <p className="break-words">Lý do: {payout.sellerVisibleMessage}</p>
        )}
        {payout.status === "paid" && (
          <>
            <h2 className="neo-card-title mt-3">Thông tin thanh toán</h2>
            <p>Thanh toán lúc: {date(payout.paidAt)}</p>
            <p className="break-all">
              Mã tham chiếu: {payout.payoutReference || "Chưa có thông tin"}
            </p>
            {admin && (
              <p className="break-words">
                Người xác nhận:{" "}
                {payout.processedBy?.fullName ||
                  payout.processedBy?.email ||
                  "Chưa có thông tin"}
              </p>
            )}
            {payout.paymentProof ? (
              <div className="min-w-0">
                <p className="break-all">
                  Chứng từ: {payout.paymentProof.originalName}
                </p>
                <Button
                  className="mt-2"
                  disabled={downloading}
                  onClick={download}
                >
                  {downloading ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  {downloading ? "Đang tải..." : "Tải chứng từ chuyển khoản"}
                </Button>
              </div>
            ) : (
              <p>Chứng từ không có sẵn cho yêu cầu này.</p>
            )}
          </>
        )}
        {admin && payout.adminNote && (
          <p className="break-words">Ghi chú nội bộ: {payout.adminNote}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {admin && payout.status === "pending" && (
            <Button onClick={() => open("approve")}>
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              Duyệt
            </Button>
          )}
          {admin && ["pending", "approved"].includes(payout.status) && (
            <Button variant="pink" onClick={() => open("reject")}>
              <XCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              Từ chối
            </Button>
          )}
          {admin && payout.status === "approved" && (
            <Button onClick={() => open("paid")}>
              <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xác nhận đã thanh toán
            </Button>
          )}
          {!admin && payout.status === "paid" && !payout.issue && (
            <Button variant="pink" onClick={() => open("issue")}>
              <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
              Tôi chưa nhận được tiền
            </Button>
          )}
        </div>
      </section>
      {payout.issue && (
        <section className="neo-card grid min-w-0 gap-3 bg-white p-5 justify-start">
          <h2 className="neo-card-title">Yêu cầu đối soát</h2>
          <StatusBadge
            value={payout.issue.status}
            presentation={{
              label:
                payout.issue.status === "OPEN"
                  ? "Đang đối soát"
                  : "Đã đối soát",
              variant: payout.issue.status === "OPEN" ? "warning" : "success",
            }}
          />
          <p>Ngày gửi: {date(payout.issue.createdAt)}</p>
          <p className="whitespace-pre-wrap break-words">
            {payout.issue.message}
          </p>
          {payout.issue.resolutionNote && (
            <p className="whitespace-pre-wrap break-words">
              Kết quả: {payout.issue.resolutionNote}
            </p>
          )}
          {payout.issue.resolvedAt && (
            <p>Hoàn tất: {date(payout.issue.resolvedAt)}</p>
          )}
          {admin && payout.issue.status === "OPEN" && (
            <Button onClick={() => open("resolve")}>
              <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
              Ghi kết quả đối soát
            </Button>
          )}
          {admin && (
            <p className="text-sm">
              Đối soát không thay đổi số dư hoặc trạng thái thanh toán. Nếu
              chuyển khoản thực sự thất bại, cần quy trình điều chỉnh tài chính
              riêng có kiểm toán.
            </p>
          )}
        </section>
      )}
      {!action && error && (
        <p role="alert" className="break-words font-bold">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={!!action}
        title={action ? titles[action] : ""}
        confirmText={
          saving
            ? action === "issue"
              ? "Đang gửi..."
              : "Đang xác nhận..."
            : action
              ? titles[action]
              : "Xác nhận"
        }
        description={
          action === "issue"
            ? "Hệ thống ghi nhận yêu cầu đã được thanh toán. Hãy kiểm tra tài khoản nhận và gửi mô tả để đối soát. Giao dịch ngân hàng có thể cần thời gian để ghi nhận."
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
        {action === "paid" && (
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
                aria-describedby={referenceError ? "payout-reference-error" : undefined}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                onChange={(e) => {
                  setReference(e.target.value);
                  setReferenceError("");
                }}
              />
              {referenceError ? (
                <p id="payout-reference-error" role="alert" className="text-sm font-bold text-red-700">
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
              maxSizeBytes={10 * 1024 * 1024}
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
            {proof && (
              <p className="break-all text-xs font-semibold text-muted">
                Tệp đã chọn: {proof.name}
              </p>
            )}
            {preview && (
              <img
                src={preview}
                alt="Xem trước chứng từ chuyển khoản"
                className="max-h-48 max-w-full object-contain"
              />
            )}
          </div>
        )}
        {action && action !== "approve" && (
          <div className="mt-4 grid gap-2">
            <label htmlFor="payout-note" className="neo-label">
              {action === "paid"
                ? "Ghi chú quản trị viên"
                : action === "resolve"
                  ? "Kết quả đối soát (người bán sẽ xem được)"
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
              onChange={(e) => {
                setNote(e.target.value);
                setNoteError("");
              }}
            />
            {noteError ? (
              <p id="payout-note-error" role="alert" className="text-sm font-bold text-red-700">
                {noteError}
              </p>
            ) : null}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 break-words font-bold">
            {error}
          </p>
        )}
      </ConfirmDialog>
      <Toast message={toast.message} type={toast.type} />
    </div>
  );
}
