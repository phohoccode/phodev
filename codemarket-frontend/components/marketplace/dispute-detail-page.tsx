"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  MessageCircle,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  disputeReasonLabels,
} from "@/components/marketplace/dispute-labels";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { DisputeAttachmentList } from "@/components/marketplace/dispute-attachment-list";
import { DisputeAttachmentPicker } from "@/components/marketplace/dispute-attachment-picker";
import { disputeApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import type {
  Dispute,
  DisputeResolutionOutcome,
  DisputeStatus,
} from "@/types/marketplace";

const roleLabels: Record<string, string> = {
  buyer: "Người mua",
  seller: "Người bán",
  admin: "Quản trị viên",
};

const closedStatuses: DisputeStatus[] = ["resolved", "rejected"];

export function DisputeDetailPage({ admin = false }: { admin?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const [dispute, setDispute] = useState<Dispute | null>(null);
  const [comment, setComment] = useState("");
  const [commentAttachments, setCommentAttachments] = useState<File[]>([]);
  const [adminNote, setAdminNote] = useState("");
  const [resolution, setResolution] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsTotalPages, setCommentsTotalPages] = useState(1);
  const [commentsLoading, setCommentsLoading] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const next = await disputeApi.detail(id);
      setDispute(next);
      setCommentsPage(1);
      setCommentsTotalPages(
        Math.max(
          1,
          Math.ceil((next.commentsTotal ?? next.comments?.length ?? 0) / 20),
        ),
      );
      setAdminNote(next.adminNote ?? "");
      setResolution(next.resolution ?? "");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải tranh chấp."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadCommentsPage(page: number) {
    try {
      setCommentsLoading(true);
      const result = await disputeApi.commentsPage(id, { page, limit: 20 });
      setDispute((current) =>
        current
          ? { ...current, comments: result.items, commentsTotal: result.total }
          : current,
      );
      setCommentsPage(result.page);
      setCommentsTotalPages(result.totalPages);
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải trao đổi."),
      );
    } finally {
      setCommentsLoading(false);
    }
  }

  async function addComment() {
    if (dispute && closedStatuses.includes(dispute.status)) {
      setToastType("error");
      setMessage("Tranh chấp đã đóng, không thể gửi phản hồi mới.");
      return;
    }
    if (!comment.trim()) {
      setToastType("error");
      setMessage("Nội dung phản hồi không được để trống.");
      return;
    }
    try {
      setSaving(true);
      await disputeApi.comment(id, comment, commentAttachments);
      setComment("");
      setCommentAttachments([]);
      await load();
      setToastType("success");
      setMessage("Đã gửi phản hồi.");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể gửi phản hồi."),
      );
    } finally {
      setSaving(false);
    }
  }

  async function update(
    status: DisputeStatus,
    outcome?: DisputeResolutionOutcome,
  ) {
    try {
      setSaving(true);
      setDispute(
        await disputeApi.adminUpdate(id, {
          status,
          outcome,
          adminNote,
          resolution,
        }),
      );
      setToastType("success");
      setMessage("Đã cập nhật tranh chấp.");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể cập nhật tranh chấp."),
      );
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  if (loading)
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Đang tải tranh chấp...
      </div>
    );
  if (!dispute)
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Không tìm thấy tranh chấp.
      </div>
    );

  return (
    <div
      className={
        admin
          ? "min-w-0 max-w-full"
          : "mx-auto min-w-0 max-w-[90rem]"
      }
    >
      <div className="neo-panel mb-6 min-w-0 max-w-full bg-paper p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge
            value={dispute.status}
            domain="dispute"
          />
          <StatusBadge
            value={dispute.reason}
            label={disputeReasonLabels[dispute.reason] ?? "Lý do khác"}
          />
        </div>
        <h1 className="mt-3 break-words neo-page-title [overflow-wrap:anywhere]">
          {dispute.product.title}
        </h1>
        <p className="mt-2 break-all text-sm font-semibold text-muted">
          {dispute.order.orderNumber}
        </p>
      </div>

      <section className="neo-card min-w-0 max-w-full bg-white p-5">
        <p className="whitespace-pre-wrap break-words font-semibold [overflow-wrap:anywhere]">
          {dispute.description}
        </p>
        <Link
          href={`/products/${dispute.product.slug}`}
          className="mt-4 inline-flex items-center gap-1.5 font-black underline decoration-4 underline-offset-4"
        >
          Xem sản phẩm <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </section>

      <section className="mt-6 min-w-0 max-w-full neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 neo-section-title">
          Trao đổi
        </h2>
        <div className="mt-4 grid min-w-0 max-w-full gap-3">
          {(dispute.comments ?? []).map((item) => (
            <div
              key={item.id}
              className="w-full min-w-0 max-w-full overflow-hidden border-2 border-black bg-paper p-3 shadow-brutal-sm"
            >
              <p className="break-words font-black uppercase [overflow-wrap:anywhere]">
                {roleLabels[item.senderRole ?? item.authorRole] ?? "Người dùng"}
                {item.senderName ? ` - ${item.senderName}` : ""}
              </p>
              <p className="mt-1 text-xs font-semibold text-muted">
                {new Date(item.createdAt).toLocaleString("vi-VN")}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words font-semibold [overflow-wrap:anywhere]">
                {item.message}
              </p>
              <DisputeAttachmentList
                disputeId={dispute.id}
                attachments={item.attachments}
              />
            </div>
          ))}
          {!dispute.comments?.length ? (
            <p className="font-black uppercase text-muted">Chưa có phản hồi.</p>
          ) : null}
          {commentsTotalPages > 1 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-black pt-3">
              <Button
                type="button"
                variant="secondary"
                disabled={commentsLoading || commentsPage <= 1}
                onClick={() => void loadCommentsPage(commentsPage - 1)}
              >
                Trang trao đổi trước
              </Button>
              <span className="text-sm font-black">
                Trang {commentsPage}/{commentsTotalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={commentsLoading || commentsPage >= commentsTotalPages}
                onClick={() => void loadCommentsPage(commentsPage + 1)}
              >
                Trang trao đổi sau
              </Button>
            </div>
          ) : null}
        </div>
        <label className="mt-5 grid min-w-0 max-w-full gap-2">
          <span className="text-sm font-black uppercase">Phản hồi</span>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={4}
            maxLength={2000}
            disabled={closedStatuses.includes(dispute.status) || saving}
            className="w-full min-w-0 max-w-full border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>
        <div className="mt-4 min-w-0 max-w-full">
          <DisputeAttachmentPicker
            files={commentAttachments}
            onChange={setCommentAttachments}
            disabled={closedStatuses.includes(dispute.status) || saving}
            onError={(error) => {
              setToastType("error");
              setMessage(error);
            }}
          />
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            className="mt-3 md:w-auto w-full"
            disabled={closedStatuses.includes(dispute.status) || saving}
            onClick={addComment}
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            Gửi phản hồi
          </Button>
        </div>
      </section>

      {admin ? (
        <section className="mt-6 neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 neo-section-title">
            Xử lý quản trị viên
          </h2>
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-black uppercase">Ghi chú quản trị viên</span>
            <textarea
              value={adminNote}
              onChange={(event) => setAdminNote(event.target.value)}
              rows={3}
              className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            />
          </label>
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-black uppercase">Kết luận</span>
            <textarea
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              rows={3}
              className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            {dispute.status === "open" && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => update("in_review")}
              >
                <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
                Đang xem xét
              </Button>
            )}
            {dispute.status === "in_review" && (
              <>
                <Button
                  type="button"
                  variant="yellow"
                  disabled={saving}
                  onClick={() => update("resolved", "BUYER_WON")}
                >
                  <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Người mua thắng (đã hoàn tiền)
                </Button>
                <Button
                  type="button"
                  variant="pink"
                  disabled={saving}
                  onClick={() => update("rejected", "SELLER_WON")}
                >
                  <XCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Người bán thắng
                </Button>
              </>
            )}
          </div>
        </section>
      ) : null}
      <Toast message={message} type={toastType} />
    </div>
  );
}
