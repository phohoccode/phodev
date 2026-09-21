"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Eye,
  Filter,
  HardDrive,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import {
  getR2CleanupBucketLabel,
  getR2CleanupReasonLabel,
  getR2CleanupStatusLabel,
} from "@/lib/r2-cleanup";
import type {
  R2CleanupBucket,
  R2CleanupJob,
  R2CleanupJobStatus,
  R2CleanupSummary,
} from "@/types/admin";

const STATUSES: R2CleanupJobStatus[] = [
  "PENDING",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "SKIPPED_REFERENCED",
];
const BUCKETS: R2CleanupBucket[] = ["PUBLIC_IMAGES", "PRIVATE_FILES"];
const TERMINAL_STATUSES = new Set<R2CleanupJobStatus>([
  "SUCCEEDED",
  "FAILED",
  "SKIPPED_REFERENCED",
]);
const ACTIVE_POLL_INTERVAL_MS = 5_000;
const IDLE_POLL_INTERVAL_MS = 30_000;

type Filters = {
  status: R2CleanupJobStatus | "";
  bucket: R2CleanupBucket | "";
  reason: string;
  createdFrom: string;
  createdTo: string;
  updatedFrom: string;
  updatedTo: string;
  sortBy: "createdAt" | "updatedAt" | "nextAttemptAt" | "attempts";
  sortOrder: "asc" | "desc";
};

type Confirmation =
  | { type: "single"; job: R2CleanupJob }
  | { type: "bulk"; count: number }
  | null;

type RefreshRequest = {
  page: number;
  activeFilters: Filters;
  silent: boolean;
  force: boolean;
  viewVersion: number;
};

const emptyFilters: Filters = {
  status: "",
  bucket: "",
  reason: "",
  createdFrom: "",
  createdTo: "",
  updatedFrom: "",
  updatedTo: "",
  sortBy: "updatedAt",
  sortOrder: "desc",
};

export function R2CleanupOperations() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status");
  const initialFilters = useMemo<Filters>(
    () => ({
      ...emptyFilters,
      status: STATUSES.includes(initialStatus as R2CleanupJobStatus)
        ? (initialStatus as R2CleanupJobStatus)
        : "",
    }),
    [initialStatus],
  );
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [summary, setSummary] = useState<R2CleanupSummary | null>(null);
  const [jobs, setJobs] = useState<R2CleanupJob[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<R2CleanupJob | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "warning";
  } | null>(null);

  const filtersRef = useRef(filters);
  const pageRef = useRef(meta.page);
  const summaryRef = useRef(summary);
  const detailRef = useRef(detail);
  const viewVersionRef = useRef(0);
  const detailVersionRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  const pendingRefreshRef = useRef<RefreshRequest | null>(null);
  const mountedRef = useRef(true);
  filtersRef.current = filters;
  pageRef.current = meta.page;
  summaryRef.current = summary;
  detailRef.current = detail;

  const refreshData = useCallback(
    async ({
      page,
      activeFilters,
      silent,
      force,
      viewVersion,
    }: RefreshRequest) => {
      if (refreshInFlightRef.current) {
        if (force)
          pendingRefreshRef.current = {
            page,
            activeFilters,
            silent,
            force,
            viewVersion,
          };
        return;
      }
      refreshInFlightRef.current = true;
      if (!silent) {
        setLoading(true);
        setError("");
      }
      const detailToRefresh = detailRef.current;
      const detailVersion = detailVersionRef.current;
      try {
        const detailPromise =
          detailToRefresh && !TERMINAL_STATUSES.has(detailToRefresh.status)
            ? adminApi.r2CleanupJob(detailToRefresh.id).catch(() => null)
            : Promise.resolve(null);
        const [nextSummary, result, nextDetail] = await Promise.all([
          adminApi.r2CleanupSummary(),
          adminApi.r2CleanupJobs({
            status: activeFilters.status,
            bucket: activeFilters.bucket,
            reason: activeFilters.reason.trim() || undefined,
            createdFrom: toIso(activeFilters.createdFrom),
            createdTo: toIso(activeFilters.createdTo),
            updatedFrom: toIso(activeFilters.updatedFrom),
            updatedTo: toIso(activeFilters.updatedTo),
            sortBy: activeFilters.sortBy,
            sortOrder: activeFilters.sortOrder,
            page,
            limit: 20,
          }),
          detailPromise,
        ]);
        if (viewVersion !== viewVersionRef.current) return;
        setSummary(nextSummary);
        setJobs(result.items);
        setMeta(pageMeta(result));
        if (silent) {
          const pageStatuses = new Map(
            result.items.map((job) => [job.id, job.status]),
          );
          setSelectedIds((current) => {
            const next = new Set(
              [...current].filter(
                (id) =>
                  !pageStatuses.has(id) || pageStatuses.get(id) === "FAILED",
              ),
            );
            return next.size === current.size ? current : next;
          });
        } else setSelectedIds(new Set());
        if (
          nextDetail &&
          detailVersion === detailVersionRef.current &&
          detailRef.current?.id === nextDetail.id
        ) {
          setDetail(nextDetail);
        }
      } catch (requestError) {
        if (!silent)
          setError(
            errorMessage(requestError, "Không thể tải tác vụ dọn dẹp R2."),
          );
      } finally {
        refreshInFlightRef.current = false;
        if (!silent) setLoading(false);
        if (mountedRef.current && pendingRefreshRef.current) {
          const nextRequest = pendingRefreshRef.current;
          pendingRefreshRef.current = null;
          void refreshData(nextRequest);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const viewVersion = ++viewVersionRef.current;
    void refreshData({
      page: 1,
      activeFilters: filters,
      silent: false,
      force: true,
      viewVersion,
    });
  }, [filters, refreshData]);

  useEffect(() => {
    let disposed = false;
    let timer: number | null = null;
    const clearTimer = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      if (disposed || document.visibilityState === "hidden") return;
      clearTimer();
      const currentSummary = summaryRef.current;
      const active =
        !currentSummary ||
        currentSummary.counts.PENDING > 0 ||
        currentSummary.counts.PROCESSING > 0;
      timer = window.setTimeout(
        async () => {
          timer = null;
          if (disposed || document.visibilityState === "hidden") return;
          await refreshData({
            page: pageRef.current,
            activeFilters: filtersRef.current,
            silent: true,
            force: false,
            viewVersion: viewVersionRef.current,
          });
          schedule();
        },
        active ? ACTIVE_POLL_INTERVAL_MS : IDLE_POLL_INTERVAL_MS,
      );
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") clearTimer();
      else
        void refreshData({
          page: pageRef.current,
          activeFilters: filtersRef.current,
          silent: true,
          force: false,
          viewVersion: viewVersionRef.current,
        }).then(schedule);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule();
    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshData]);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4_000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const failedOnPage = jobs.filter((job) => job.status === "FAILED");
  const allFailedSelected =
    failedOnPage.length > 0 &&
    failedOnPage.every((job) => selectedIds.has(job.id));

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters({ ...draftFilters });
  }

  function clearFilters() {
    setDraftFilters(emptyFilters);
    setFilters(emptyFilters);
  }

  function manualRefresh() {
    void refreshData({
      page: pageRef.current,
      activeFilters: filtersRef.current,
      silent: false,
      force: true,
      viewVersion: viewVersionRef.current,
    });
  }

  function changePage(page: number) {
    const viewVersion = ++viewVersionRef.current;
    void refreshData({
      page,
      activeFilters: filtersRef.current,
      silent: false,
      force: true,
      viewVersion,
    });
  }

  async function openDetail(id: string) {
    const version = ++detailVersionRef.current;
    setDetailLoading(true);
    try {
      const nextDetail = await adminApi.r2CleanupJob(id);
      if (version === detailVersionRef.current) setDetail(nextDetail);
    } catch (requestError) {
      setToast({
        message: errorMessage(requestError, "Không thể tải chi tiết tác vụ."),
        type: "error",
      });
    } finally {
      if (version === detailVersionRef.current) setDetailLoading(false);
    }
  }

  function closeDetail() {
    detailVersionRef.current += 1;
    setDetail(null);
  }

  async function confirmRetry() {
    if (!confirmation) return;
    setActing(true);
    try {
      if (confirmation.type === "single") {
        const updated = await adminApi.retryR2CleanupJob(confirmation.job.id);
        setDetail((current) =>
          current?.id === updated.id ? updated : current,
        );
        setToast({
          message: "Đã đưa tác vụ vào hàng đợi xử lý lại.",
          type: "success",
        });
      } else {
        const result = await adminApi.retryR2CleanupJobs([...selectedIds]);
        setToast({
          message: `Đã đưa ${result.acceptedCount}/${result.requestedCount} tác vụ vào hàng đợi.${result.skippedCount ? ` Bỏ qua ${result.skippedCount} tác vụ không còn hợp lệ.` : ""}`,
          type: result.skippedCount ? "warning" : "success",
        });
      }
      setConfirmation(null);
      await refreshData({
        page: pageRef.current,
        activeFilters: filtersRef.current,
        silent: false,
        force: true,
        viewVersion: viewVersionRef.current,
      });
    } catch (requestError) {
      setToast({
        message: errorMessage(
          requestError,
          "Không thể đưa tác vụ vào hàng đợi.",
        ),
        type: "error",
      });
    } finally {
      setActing(false);
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllFailed() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allFailedSelected) failedOnPage.forEach((job) => next.delete(job.id));
      else failedOnPage.forEach((job) => next.add(job.id));
      return next;
    });
  }

  if (loading && !summary && jobs.length === 0) {
    return <AdminLoadingState label="Đang tải trạng thái dọn dẹp R2..." />;
  }
  if (error && !summary) {
    return <AdminErrorState message={error} onRetry={manualRefresh} />;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dọn dẹp Cloudflare R2"
        description="Theo dõi các tệp đang chờ được xóa khỏi Cloudflare R2. Sau khi dữ liệu liên quan đã được xóa khỏi MySQL, hệ thống sẽ đưa tệp vào hàng đợi dọn dẹp. Trước khi xóa thực tế, hệ thống sẽ kiểm tra lại để đảm bảo tệp không còn được sử dụng ở bất kỳ đâu. Nếu tác vụ xóa thất bại, bạn có thể thử lại để đưa tác vụ trở lại hàng đợi."
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={manualRefresh}
            disabled={loading}
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Làm mới
          </Button>
        }
      />

      {summary ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <AdminStatCard
            label="Đang chờ"
            value={summary.counts.PENDING}
            icon={Clock3}
          />
          <AdminStatCard
            label="Đang xử lý"
            value={summary.counts.PROCESSING}
            tone="blue"
            icon={RefreshCw}
          />
          <AdminStatCard
            label="Thành công"
            value={summary.counts.SUCCEEDED}
            tone="green"
            icon={CheckCircle2}
          />
          <AdminStatCard
            label="Thất bại"
            value={summary.counts.FAILED}
            tone="pink"
            icon={AlertTriangle}
          />
          <AdminStatCard
            label="Bỏ qua vì đang dùng"
            value={summary.counts.SKIPPED_REFERENCED}
            tone="blue"
            icon={HardDrive}
          />
        </section>
      ) : null}

      {summary ? (
        <section className="grid gap-3 border-2 border-black bg-white p-4 shadow-brutal sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Thất bại 24 giờ" value={summary.failedLast24h} />
          <Metric label="Thất bại 7 ngày" value={summary.failedLast7d} />
          <Metric label="Đã lên lịch thử lại" value={summary.retryScheduled} />
          <Metric label="Đang xử lý quá hạn" value={summary.processingStale} />
          <Metric
            label="Tác vụ chờ lâu nhất"
            value={formatAge(summary.oldestPendingAgeSeconds)}
          />
        </section>
      ) : null}

      <form
        onSubmit={applyFilters}
        aria-label="Bộ lọc dọn dẹp R2"
        className="neo-card grid gap-3 bg-white p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-4"
      >
        <SelectField
          label="Trạng thái"
          value={draftFilters.status}
          onChange={(value) =>
            setDraftFilters((current) => ({
              ...current,
              status: value as Filters["status"],
            }))
          }
          options={STATUSES.map((status) => ({
            value: status,
            label: getR2CleanupStatusLabel(status),
          }))}
          emptyLabel="Tất cả trạng thái"
        />
        <SelectField
          label="Kho lưu trữ"
          value={draftFilters.bucket}
          onChange={(value) =>
            setDraftFilters((current) => ({
              ...current,
              bucket: value as Filters["bucket"],
            }))
          }
          options={BUCKETS.map((bucket) => ({
            value: bucket,
            label: getR2CleanupBucketLabel(bucket),
          }))}
          emptyLabel="Tất cả kho lưu trữ"
        />
        <label className="grid gap-2">
          <span className="neo-label">Lý do</span>
          <Input
            value={draftFilters.reason}
            maxLength={191}
            placeholder="Ví dụ: source_replaced"
            onChange={(event) =>
              setDraftFilters((current) => ({
                ...current,
                reason: event.target.value,
              }))
            }
          />
        </label>
        <SelectField
          label="Sắp xếp"
          value={`${draftFilters.sortBy}:${draftFilters.sortOrder}`}
          onChange={(value) => {
            const [sortBy, sortOrder] = value.split(":") as [
              Filters["sortBy"],
              Filters["sortOrder"],
            ];
            setDraftFilters((current) => ({ ...current, sortBy, sortOrder }));
          }}
          options={[
            { value: "updatedAt:desc", label: "Cập nhật mới nhất" },
            { value: "updatedAt:asc", label: "Cập nhật cũ nhất" },
            { value: "createdAt:desc", label: "Tạo mới nhất" },
            { value: "nextAttemptAt:asc", label: "Lần thử kế tiếp" },
            { value: "attempts:desc", label: "Nhiều lần thử nhất" },
          ]}
        />
        <DateField
          label="Tạo từ"
          value={draftFilters.createdFrom}
          onChange={(createdFrom) =>
            setDraftFilters((current) => ({ ...current, createdFrom }))
          }
        />
        <DateField
          label="Tạo đến"
          value={draftFilters.createdTo}
          onChange={(createdTo) =>
            setDraftFilters((current) => ({ ...current, createdTo }))
          }
        />
        <DateField
          label="Cập nhật từ"
          value={draftFilters.updatedFrom}
          onChange={(updatedFrom) =>
            setDraftFilters((current) => ({ ...current, updatedFrom }))
          }
        />
        <DateField
          label="Cập nhật đến"
          value={draftFilters.updatedTo}
          onChange={(updatedTo) =>
            setDraftFilters((current) => ({ ...current, updatedTo }))
          }
        />
        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row xl:col-span-4">
          <Button type="submit" variant="pink" disabled={loading}>
            <Filter aria-hidden="true" className="h-4 w-4" />
            Lọc
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={clearFilters}
            disabled={loading}
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            Xóa lọc
          </Button>
          <Button
            type="button"
            variant="pink"
            className="sm:ml-auto"
            disabled={selectedIds.size === 0 || acting}
            onClick={() =>
              setConfirmation({ type: "bulk", count: selectedIds.size })
            }
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            Thử lại {selectedIds.size} tác vụ
          </Button>
        </div>
      </form>

      {error ? (
        <AdminErrorState message={error} onRetry={manualRefresh} />
      ) : null}
      {loading && summary ? (
        <AdminLoadingState label="Đang cập nhật danh sách..." />
      ) : null}

      <section className="overflow-hidden border-2 border-black bg-white shadow-brutal">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-left text-sm">
            <thead className="border-b-2 border-black bg-acid text-xs font-black uppercase">
              <tr>
                <th className="w-12 p-3">
                  <input
                    type="checkbox"
                    aria-label="Chọn mọi tác vụ thất bại trên trang"
                    checked={allFailedSelected}
                    disabled={failedOnPage.length === 0}
                    onChange={toggleAllFailed}
                    className="h-4 w-4 accent-black"
                  />
                </th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3">Đối tượng</th>
                <th className="p-3">Lý do</th>
                <th className="p-3">Lần thử</th>
                <th className="p-3">Cập nhật</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-black">
              {jobs.map((job) => (
                <tr key={job.id} className="align-top hover:bg-paper/60">
                  <td className="p-3">
                    <input
                      type="checkbox"
                      aria-label={`Chọn tác vụ ${job.id}`}
                      checked={selectedIds.has(job.id)}
                      disabled={job.status !== "FAILED"}
                      onChange={() => toggleSelected(job.id)}
                      className="h-4 w-4 accent-black"
                    />
                  </td>
                  <td className="p-3">
                    <StatusBadge
                      value={job.status}
                      domain="r2_cleanup"
                      label={getR2CleanupStatusLabel(job.status)}
                    />
                  </td>
                  <td className="max-w-[340px] p-3">
                    <p className="font-black">
                      {getR2CleanupBucketLabel(job.logicalBucket)}
                    </p>
                    <p
                      className="mt-1 break-all font-mono text-xs font-semibold text-muted"
                      title={job.storageKey}
                    >
                      {job.storageKey}
                    </p>
                  </td>
                  <td className="max-w-[260px] p-3">
                    <p className="font-bold">
                      {getR2CleanupReasonLabel(job.reason)}
                    </p>
                    <p
                      className="mt-1 truncate text-xs font-semibold text-muted"
                      title={job.lastError ?? ""}
                    >
                      {job.lastError || "Không có lỗi"}
                    </p>
                  </td>
                  <td className="p-3 font-black tabular-nums">
                    {job.attempts}/{job.maxAttempts}
                  </td>
                  <td className="p-3 font-semibold">
                    {formatDateTime(job.updatedAt)}
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-10"
                        disabled={detailLoading}
                        onClick={() => void openDetail(job.id)}
                      >
                        <Eye aria-hidden="true" className="h-4 w-4" />
                        Xem
                      </Button>
                      {job.status === "FAILED" ? (
                        <Button
                          type="button"
                          variant="yellow"
                          className="h-10"
                          disabled={acting}
                          onClick={() =>
                            setConfirmation({ type: "single", job })
                          }
                        >
                          <RotateCcw aria-hidden="true" className="h-4 w-4" />
                          Thử lại
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!jobs.length && !loading ? (
          <div className="p-5">
            <AdminEmptyState
              title="Không có tác vụ phù hợp."
              description="Điều chỉnh bộ lọc hoặc làm mới dữ liệu."
            />
          </div>
        ) : null}
        <div className="px-4 pb-4">
          <AdminPagination {...meta} onPageChange={changePage} />
        </div>
      </section>

      <Dialog
        open={Boolean(detail)}
        title="Chi tiết tác vụ dọn dẹp R2"
        size="3xl"
        onClose={closeDetail}
        closeOnEscape={!acting}
        lockBodyScroll
      >
        {detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StatusBadge
                value={detail.status}
                domain="r2_cleanup"
                label={getR2CleanupStatusLabel(detail.status)}
              />
              {detail.status === "FAILED" ? (
                <Button
                  type="button"
                  variant="yellow"
                  disabled={acting}
                  onClick={() => {
                    setConfirmation({ type: "single", job: detail });
                    closeDetail();
                  }}
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  Đưa vào hàng đợi lại
                </Button>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Detail label="Job ID" value={detail.id} mono />
              <Detail
                label="Kho lưu trữ"
                value={getR2CleanupBucketLabel(detail.logicalBucket)}
                secondary={detail.logicalBucket}
              />
              <Detail label="Storage key" value={detail.storageKey} mono />
              <Detail
                label="Lý do"
                value={getR2CleanupReasonLabel(detail.reason)}
                secondary={detail.reason}
              />
              <Detail
                label="Đối tượng"
                value={detail.entityType}
                secondary={detail.entityId || undefined}
              />
              <Detail
                label="Số lần thử"
                value={`${detail.attempts}/${detail.maxAttempts}`}
                secondary={`Thử lại thủ công: ${detail.manualRetryCount}`}
              />
              <Detail
                label="Lần thử kế tiếp"
                value={
                  TERMINAL_STATUSES.has(detail.status)
                    ? "-"
                    : formatDateTime(detail.nextAttemptAt)
                }
              />
              <Detail
                label="Lease xử lý"
                value={
                  detail.status === "PROCESSING"
                    ? formatDateTime(detail.lockedAt)
                    : "-"
                }
              />
              <Detail
                label="Tạo lúc"
                value={formatDateTime(detail.createdAt)}
              />
              <Detail
                label="Cập nhật lúc"
                value={formatDateTime(detail.updatedAt)}
              />
              <Detail
                label="Hoàn tất lúc"
                value={formatDateTime(detail.completedAt)}
              />
              <Detail
                label="Lần thử lại thủ công gần nhất"
                value={formatDateTime(detail.lastManualRetryAt)}
                secondary={detail.lastManualRetryBy || undefined}
              />
            </div>
            <div className="border-2 border-black bg-paper p-4 shadow-brutal-sm">
              <p className="text-xs font-black uppercase text-muted">
                Lỗi gần nhất
              </p>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-xs font-semibold leading-6 text-black">
                {detail.lastError || "Không có lỗi được ghi nhận."}
              </pre>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmation)}
        title={
          confirmation?.type === "bulk"
            ? `Thử lại ${confirmation.count} tác vụ?`
            : "Đưa tác vụ vào hàng đợi lại?"
        }
        description={
          confirmation?.type === "bulk"
            ? `Hệ thống chỉ xếp lại tối đa ${confirmation.count} tác vụ thất bại đã chọn. Tác vụ nền sẽ kiểm tra lại tham chiếu trước khi thực hiện.`
            : "Bạn có chắc muốn đưa tác vụ này vào hàng đợi xử lý lại? Tác vụ nền sẽ kiểm tra lại dữ liệu MySQL trước khi xóa đối tượng."
        }
        confirmText="Đưa vào hàng đợi"
        loading={acting}
        onConfirm={confirmRetry}
        onClose={() => {
          if (!acting) setConfirmation(null);
        }}
      />
      {toast ? <Toast message={toast.message} type={toast.type} /> : null}
    </div>
  );
}

function SelectField({
  label,
  value,
  emptyLabel,
  options,
  onChange,
}: {
  label: string;
  value: string;
  emptyLabel?: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-2">
      <span className="neo-label">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="neo-select min-w-0 w-full sm:w-52"
      >
        {emptyLabel ? <option value="">{emptyLabel}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-2">
      <span className="neo-label">{label}</span>
      <Input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xs font-black uppercase text-muted">{label}</p>
      <p className="mt-1 text-lg font-black tabular-nums">{value}</p>
    </div>
  );
}

function Detail({
  label,
  value,
  secondary,
  mono = false,
}: {
  label: string;
  value: string;
  secondary?: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0 border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="text-xs font-black uppercase text-muted">{label}</p>
      <p
        className={`mt-1 break-all font-bold ${mono ? "font-mono text-xs" : ""}`}
      >
        {value}
      </p>
      {secondary ? (
        <p className="mt-1 break-all text-xs font-semibold text-muted">
          {secondary}
        </p>
      ) : null}
    </div>
  );
}

function toIso(value: string) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function formatDateTime(value?: string | null) {
  if (!value) return "Chưa có";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không xác định"
    : date.toLocaleString("vi-VN");
}

function formatAge(value?: number | null) {
  if (value === null || value === undefined) return "Không có";
  if (value < 60) return `${value} giây`;
  if (value < 3_600) return `${Math.floor(value / 60)} phút`;
  if (value < 86_400) return `${Math.floor(value / 3_600)} giờ`;
  return `${Math.floor(value / 86_400)} ngày`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
