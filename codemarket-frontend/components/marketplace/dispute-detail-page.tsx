"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  disputeReasonLabels,
  disputeStatusLabels,
} from "@/components/marketplace/dispute-labels";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { disputeApi } from "@/lib/marketplace";
import type { Dispute, DisputeStatus } from "@/types/marketplace";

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
  const [adminNote, setAdminNote] = useState("");
  const [resolution, setResolution] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load() {
    try {
      setLoading(true);
      const next = await disputeApi.detail(id);
      setDispute(next);
      setAdminNote(next.adminNote ?? "");
      setResolution(next.resolution ?? "");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể tải tranh chấp.",
      );
    } finally {
      setLoading(false);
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
      await disputeApi.comment(id, comment);
      setComment("");
      await load();
      setToastType("success");
      setMessage("Đã gửi phản hồi.");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error ? error.message : "Không thể gửi phản hồi.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function update(status: DisputeStatus) {
    try {
      setSaving(true);
      setDispute(
        await disputeApi.adminUpdate(id, { status, adminNote, resolution }),
      );
      setToastType("success");
      setMessage("Đã cập nhật tranh chấp.");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật tranh chấp.",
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
      className={admin ? "" : "mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8"}
    >
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge
            value={dispute.status}
            label={disputeStatusLabels[dispute.status]}
          />
          <StatusBadge
            value={dispute.reason}
            label={disputeReasonLabels[dispute.reason]}
          />
        </div>
        <h1 className="mt-3 break-words text-4xl font-black uppercase text-black">
          {dispute.product.title}
        </h1>
        <p className="mt-2 break-all text-sm font-semibold text-muted">
          {dispute.order.orderNumber}
        </p>
      </div>

      <section className="neo-card bg-white p-5">
        <p className="break-words font-semibold">{dispute.description}</p>
        <Link
          href={`/products/${dispute.product.slug}`}
          className="mt-4 inline-block font-black underline decoration-4 underline-offset-4"
        >
          Xem sản phẩm
        </Link>
      </section>

      <section className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase">
          Trao đổi
        </h2>
        <div className="mt-4 grid gap-3">
          {(dispute.comments ?? []).map((item) => (
            <div
              key={item.id}
              className="border-2 border-black bg-paper p-3 shadow-brutal-sm"
            >
              <p className="font-black uppercase">
                {roleLabels[item.senderRole ?? item.authorRole] ?? "Người dùng"}
                {item.senderName ? ` - ${item.senderName}` : ""}
              </p>
              <p className="mt-1 break-words font-semibold">{item.message}</p>
            </div>
          ))}
          {!dispute.comments?.length ? (
            <p className="font-black uppercase text-muted">Chưa có phản hồi.</p>
          ) : null}
        </div>
        <label className="mt-5 grid gap-2">
          <span className="text-sm font-black uppercase">Phản hồi</span>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={4}
            maxLength={2000}
            disabled={closedStatuses.includes(dispute.status) || saving}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>
        <Button
          type="button"
          className="mt-3"
          disabled={saving}
          onClick={addComment}
        >
          Gửi phản hồi
        </Button>
      </section>

      {admin ? (
        <section className="mt-6 neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase">
            Xử lý admin
          </h2>
          <label className="mt-4 grid gap-2">
            <span className="text-sm font-black uppercase">Ghi chú admin</span>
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
                Đang xem xét
              </Button>
            )}
            {dispute.status === "in_review" && (
              <>
                <Button
                  type="button"
                  variant="yellow"
                  disabled={saving}
                  onClick={() => update("resolved")}
                >
                  Xử lý xong
                </Button>
                <Button
                  type="button"
                  variant="pink"
                  disabled={saving}
                  onClick={() => update("rejected")}
                >
                  Từ chối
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
