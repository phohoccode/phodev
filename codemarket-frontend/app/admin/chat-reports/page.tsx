"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MessageSquareWarning, Search } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type {
  AdminChatReport,
  AdminChatReportStats,
  AdminChatReportStatus,
} from "@/types/admin";
import type { ChatMessage } from "@/types/chat";
import { formatChatTime, formatChatTimeTitle } from "@/utils/date";

type Filters = {
  q: string;
  status: AdminChatReportStatus | "";
  fromDate: string;
  toDate: string;
  sortOrder: "asc" | "desc";
};

const initialFilters: Filters = {
  q: "",
  status: "",
  fromDate: "",
  toDate: "",
  sortOrder: "desc",
};

const statusLabels: Record<AdminChatReportStatus, string> = {
  OPEN: "Chờ xử lý",
  PROCESSING: "Đang xử lý",
  RESOLVED: "Đã giải quyết",
  REJECTED: "Đã từ chối",
};

const emptyStats: AdminChatReportStats = {
  total: 0,
  open: 0,
  processing: 0,
  resolved: 0,
  rejected: 0,
};

function TimeText({ value }: { value?: string | null }) {
  if (!value) return <>-</>;

  return (
    <span title={formatChatTimeTitle(value)}>{formatChatTime(value)}</span>
  );
}

function displayName(
  user?: {
    email?: string;
    fullName?: string | null;
    username?: string | null;
  } | null,
) {
  return user?.fullName || user?.username || user?.email || "-";
}

function messageRole(report: AdminChatReport, message: ChatMessage) {
  if (message.senderId === report.conversation.buyerId) return "Buyer";
  if (message.senderId === report.conversation.seller.userId) return "Seller";
  return "System";
}

export default function AdminChatReportsPage() {
  const [items, setItems] = useState<AdminChatReport[]>([]);
  const [stats, setStats] = useState<AdminChatReportStats>(emptyStats);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(initialFilters);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [selected, setSelected] = useState<AdminChatReport | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [lockReason, setLockReason] = useState("");
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  async function load(nextPage = meta.page, nextFilters = appliedFilters) {
    try {
      setLoading(true);
      const result = await adminApi.chatReports({
        ...nextFilters,
        page: nextPage,
        limit: 20,
      });
      setItems(result.items);
      setStats(result.stats);
      setMeta(pageMeta(result));
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Không thể tải báo cáo chat.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, initialFilters);
  }, []);

  function showToast(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function updateFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function submitFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedFilters(filters);
    void load(1, filters);
  }

  function clearFilters() {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    void load(1, initialFilters);
  }

  async function openDetail(id: string) {
    try {
      setDetailLoading(true);
      const detail = await adminApi.chatReport(id);
      setSelected(detail);
      setAdminNote(detail.adminNote ?? "");
      setLockReason(detail.conversation.lockReason ?? "");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Không thể tải chi tiết báo cáo chat.",
        "error",
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function updateStatus(status: AdminChatReportStatus) {
    if (!selected) return;
    try {
      setActionLoading(true);
      const next = await adminApi.updateChatReportStatus(selected.id, {
        status,
        adminNote,
      });
      setSelected(next);
      setAdminNote(next.adminNote ?? "");
      showToast("Đã cập nhật trạng thái báo cáo.");
      void load(meta.page);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật báo cáo chat.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function toggleLock() {
    if (!selected) return;
    try {
      setActionLoading(true);
      const conversation = selected.conversation.isLocked
        ? await adminApi.unlockChatConversation(selected.conversation.id)
        : await adminApi.lockChatConversation(
            selected.conversation.id,
            lockReason,
          );
      setSelected((current) =>
        current ? { ...current, conversation } : current,
      );
      showToast(
        conversation.isLocked
          ? "Đã khóa cuộc trò chuyện."
          : "Đã mở khóa cuộc trò chuyện.",
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật trạng thái khóa chat.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  }

  const selectedMessages = useMemo(
    () => selected?.conversation.messages ?? [],
    [selected],
  );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <MessageSquareWarning aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-black uppercase text-black">Quản trị</p>
            <h1 className="neo-page-title">Báo cáo chat</h1>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm font-bold leading-6 text-muted">
          Admin chỉ xem nội dung trò chuyện khi cuộc trò chuyện đã có báo cáo.
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <AdminStatCard label="Tổng báo cáo" value={stats.total} />
        <AdminStatCard label="Chờ xử lý" value={stats.open} tone="yellow" />
        <AdminStatCard
          label="Đang xử lý"
          value={stats.processing}
          tone="blue"
        />
        <AdminStatCard
          label="Đã giải quyết"
          value={stats.resolved}
          tone="green"
        />
        <AdminStatCard label="Đã từ chối" value={stats.rejected} tone="pink" />
      </div>

      <form onSubmit={submitFilters} className="neo-card mb-6 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
          <Input
            value={filters.q}
            onChange={(event) => updateFilter("q", event.target.value)}
            placeholder="Tìm buyer, seller, email, sản phẩm, ID chat"
          />
          <select
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="OPEN">Chờ xử lý</option>
            <option value="PROCESSING">Đang xử lý</option>
            <option value="RESOLVED">Đã giải quyết</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
          <Input
            type="date"
            value={filters.fromDate}
            onChange={(event) => updateFilter("fromDate", event.target.value)}
            aria-label="Ngày bắt đầu"
          />
          <Input
            type="date"
            value={filters.toDate}
            onChange={(event) => updateFilter("toDate", event.target.value)}
            aria-label="Ngày kết thúc"
          />
          <select
            value={filters.sortOrder}
            onChange={(event) => updateFilter("sortOrder", event.target.value)}
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="desc">Mới nhất</option>
            <option value="asc">Cũ nhất</option>
          </select>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="submit" variant="yellow" disabled={loading}>
            <Search aria-hidden="true" className="h-5 w-5" />
            {loading ? "Đang lọc..." : "Tìm kiếm"}
          </Button>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            Xóa lọc
          </Button>
        </div>
      </form>

      <section className="neo-card bg-white p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] table-fixed text-left">
            <colgroup>
              <col className="w-[160px]" />
              <col className="w-[210px]" />
              <col className="w-[210px]" />
              <col className="w-[220px]" />
              <col className="w-[220px]" />
              <col className="w-[170px]" />
              <col className="w-[170px]" />
              <col className="w-[140px]" />
            </colgroup>
            <thead>
              <tr className="border-b-2 border-black">
                <th className="p-3 font-black uppercase">ID</th>
                <th className="p-3 font-black uppercase">Người báo cáo</th>
                <th className="p-3 font-black uppercase">Người bị báo cáo</th>
                <th className="p-3 font-black uppercase">Sản phẩm</th>
                <th className="p-3 font-black uppercase">Lý do</th>
                <th className="p-3 font-black uppercase">Trạng thái</th>
                <th className="p-3 font-black uppercase">Ngày tạo</th>
                <th className="p-3 text-right font-black uppercase">
                  Chi tiết
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-4">
                    <AdminLoadingState label="ĐANG TẢI BÁO CÁO CHAT..." />
                  </td>
                </tr>
              ) : null}
              {!loading &&
                items.map((item) => {
                  const reporterIsBuyer =
                    item.reporterId === item.conversation.buyerId;
                  const reportedUser = reporterIsBuyer
                    ? item.conversation.seller.user
                    : item.conversation.buyer;
                  return (
                    <tr
                      key={item.id}
                      className="border-b-2 border-black last:border-b-0"
                    >
                      <td className="truncate p-3 font-bold" title={item.id}>
                        {item.id}
                      </td>
                      <td className="min-w-0 p-3">
                        <p className="truncate font-black">
                          {displayName(item.reporter)}
                        </p>
                        <p className="truncate text-xs font-semibold text-muted">
                          {item.reporter.email}
                        </p>
                      </td>
                      <td className="min-w-0 p-3">
                        <p className="truncate font-black">
                          {displayName(reportedUser)}
                        </p>
                        <p className="truncate text-xs font-semibold text-muted">
                          {reportedUser.email}
                        </p>
                      </td>
                      <td className="truncate p-3 font-bold">
                        {item.conversation.product.title}
                      </td>
                      <td className="line-clamp-2 p-3 font-semibold">
                        {item.reason}
                      </td>
                      <td className="p-3">
                        <StatusBadge
                          value={item.status}
                          label={statusLabels[item.status]}
                        />
                      </td>
                      <td className="p-3 font-semibold">
                        <TimeText value={item.createdAt} />
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-10"
                          disabled={detailLoading}
                          onClick={() => void openDetail(item.id)}
                        >
                          Xem chi tiết
                        </Button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        {!loading && items.length === 0 ? (
          <AdminEmptyState title="Chưa có báo cáo chat." />
        ) : null}
        <AdminPagination {...meta} onPageChange={load} />
      </section>

      {selected ? (
        <section className="neo-card mt-6 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 border-b-2 border-black pb-4 lg:flex-row items-start">
            <div className="min-w-0">
              <p className="text-sm font-black uppercase text-muted">
                Chi tiết báo cáo
              </p>
              <h2 className="mt-1 break-words text-2xl font-black uppercase text-black">
                {selected.conversation.product.title}
              </h2>
              <p className="mt-2 break-all text-sm font-bold text-muted">
                Conversation ID: {selected.conversationId}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                value={selected.status}
                label={statusLabels[selected.status]}
              />
              {selected.conversation.isLocked ? (
                <StatusBadge value="blocked" label="Đã khóa chat" />
              ) : (
                <StatusBadge value="active" label="Đang mở" />
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[260px_1fr]">
            <div className="space-y-4">
              <div className="overflow-hidden border-2 border-black bg-paper shadow-brutal-sm">
                <ImageWithLoading
                  src={
                    selected.conversation.product.thumbnailUrl ||
                    "/placeholder-product.png"
                  }
                  alt={selected.conversation.product.title}
                  wrapperClassName="aspect-square w-full"
                  className="aspect-square w-full object-cover"
                />
              </div>
              <Link
                href={`/products/${selected.conversation.product.slug}`}
                className={buttonClassName("yellow", "w-full")}
              >
                Xem sản phẩm
              </Link>
              <InfoCard
                label="Giá"
                value={formatCurrency(selected.conversation.product.price)}
              />
              <InfoCard
                label="Buyer"
                value={`${displayName(selected.conversation.buyer)} - ${selected.conversation.buyer.email}`}
              />
              <InfoCard
                label="Seller"
                value={`${selected.conversation.seller.shopName || displayName(selected.conversation.seller.user)} - ${selected.conversation.seller.user.email}`}
              />
              <InfoCard
                label="Người báo cáo"
                value={`${displayName(selected.reporter)} - ${selected.reporter.email}`}
              />
              <InfoCard
                label="Ngày tạo"
                value={<TimeText value={selected.createdAt} />}
              />
            </div>

            <div className="min-w-0 space-y-5">
              <div className="neo-card bg-surface p-4">
                <p className="text-sm font-black uppercase">Lý do báo cáo</p>
                <p className="mt-2 whitespace-pre-wrap break-words font-semibold">
                  {selected.reason}
                </p>
              </div>

              <div className="neo-card bg-paper p-4">
                <p className="text-sm font-black uppercase">Xử lý báo cáo</p>
                <textarea
                  value={adminNote}
                  onChange={(event) => setAdminNote(event.target.value)}
                  rows={4}
                  className="mt-3 w-full border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
                  placeholder="Ghi chú nội bộ"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {selected.status === "OPEN" && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={actionLoading}
                      onClick={() => void updateStatus("PROCESSING")}
                    >
                      Chuyển sang xử lý
                    </Button>
                  )}
                  {selected.status === "PROCESSING" && (
                    <>
                      <Button
                        type="button"
                        variant="yellow"
                        disabled={actionLoading}
                        onClick={() => void updateStatus("RESOLVED")}
                      >
                        Đã giải quyết
                      </Button>
                      <Button
                        type="button"
                        variant="pink"
                        disabled={actionLoading}
                        onClick={() => void updateStatus("REJECTED")}
                      >
                        Từ chối
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className="neo-card bg-white p-4">
                <p className="text-sm font-black uppercase">
                  Khóa cuộc trò chuyện
                </p>
                <p className="mt-2 text-sm font-semibold text-muted">
                  Khi khóa, buyer và seller vẫn xem được lịch sử nhưng không thể
                  gửi thêm tin nhắn.
                </p>
                <textarea
                  value={lockReason}
                  onChange={(event) => setLockReason(event.target.value)}
                  rows={3}
                  disabled={selected.conversation.isLocked}
                  className="mt-3 w-full border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid disabled:opacity-60"
                  placeholder="Lý do khóa chat"
                />
                <Button
                  type="button"
                  variant={
                    selected.conversation.isLocked ? "secondary" : "pink"
                  }
                  className="mt-3"
                  disabled={actionLoading}
                  onClick={() => void toggleLock()}
                >
                  {selected.conversation.isLocked
                    ? "Mở khóa chat"
                    : "Khóa cuộc trò chuyện"}
                </Button>
              </div>

              <div className="neo-card bg-surface p-4">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-sm font-black uppercase">
                    Lịch sử chat chỉ đọc
                  </p>
                  <span className="text-xs font-black uppercase text-muted">
                    {selectedMessages.length} tin nhắn gần nhất
                  </span>
                </div>
                {selected.conversation.isLocked ? (
                  <div className="mb-4 border-2 border-black bg-punch p-3 text-sm font-black uppercase shadow-brutal-sm">
                    Cuộc trò chuyện đã bị khóa bởi quản trị viên.
                  </div>
                ) : null}
                {selectedMessages.length === 0 ? (
                  <AdminEmptyState title="Cuộc trò chuyện chưa có tin nhắn." />
                ) : (
                  <div className="max-h-[34rem] space-y-3 overflow-y-auto border-2 border-black bg-white p-3">
                    {selectedMessages.map((message) => {
                      const role = messageRole(selected, message);
                      const isBuyer = role === "Buyer";
                      return (
                        <div
                          key={message.id}
                          className={`flex ${isBuyer ? "justify-start" : "justify-end"}`}
                        >
                          <div
                            className={`max-w-[min(80%,34rem)] border-2 border-black p-3 shadow-brutal-sm ${
                              isBuyer ? "bg-white" : "bg-acid"
                            }`}
                          >
                            <p className="mb-2 text-xs font-black uppercase text-muted">
                              {role} - <TimeText value={message.createdAt} /> -{" "}
                              {message.isRead ? "Đã đọc" : "Chưa đọc"}
                            </p>
                            {message.isRevoked ? (
                              <p className="mb-2 border-2 border-black bg-paper px-2 py-1 text-xs font-black uppercase shadow-brutal-sm">
                                Đã thu hồi lúc{" "}
                                <TimeText value={message.revokedAt} /> bởi{" "}
                                {message.revokedBy ?? "-"}
                              </p>
                            ) : null}
                            {message.content ? (
                              <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6">
                                {message.content}
                              </p>
                            ) : null}
                            {message.imageUrl ? (
                              <ImageWithLoading
                                src={message.imageUrl}
                                alt="Ảnh trong chat"
                                wrapperClassName="mt-2 max-h-64 w-full border-2 border-black"
                                className="max-h-64 w-full object-contain"
                              />
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <Toast message={toast} type={toastType} />
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="text-xs font-black uppercase text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-bold text-black">{value}</p>
    </div>
  );
}
