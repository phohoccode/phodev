import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { refundStatusLabel, refundStatusVariant } from "@/utils/status";

function RefundDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [refund, setRefund] = useState<RefundSummary>();
  const [error, setError] = useState<string>();
  const requestVersionRef = useRef(0);
  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setRefund(undefined);
    setError(undefined);
    if (!id) return;
    refundsApi.get(id).then(
      (value) => {
        if (requestVersion === requestVersionRef.current) setRefund(value);
      },
      (reason: unknown) => {
        if (requestVersion === requestVersionRef.current) {
          setError(getUserFacingErrorMessage(reason, "Không thể tải yêu cầu hoàn tiền. Vui lòng thử lại."));
        }
      },
    );
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (error) return <Page className="min-h-page w-full min-w-0"><ErrorState message={error} onRetry={load} /></Page>;
  if (!refund) return <Page className="min-h-page w-full min-w-0"><LoadingState /></Page>;
  return <Page className="min-h-page w-full min-w-0"><div className="mb-5 mt-1"><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">Hỗ trợ sau mua</span><Text className="block text-3xl font-semibold leading-tight">Thông tin yêu cầu.</Text></div><Box className="mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft"><div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1 basis-44"><span className="block break-words text-lg font-semibold leading-tight">Trạng thái yêu cầu</span><span className="mt-0.5 block break-words text-sm leading-tight text-muted">Gửi lúc {formatDateTime(refund.requestedAt)}</span></div><StatusBadge label={refundStatusLabel(refund.status)} variant={refundStatusVariant(refund.status)} /></div><Text className="my-3 block truncate text-mini-price font-bold leading-tight tabular-nums text-brand-strong">{formatCurrency(refund.amount)}</Text><Text className="mt-2.5 block whitespace-pre-wrap break-words leading-relaxed text-ink-soft">{refund.reason}</Text>{refund.failureReason ? <Text className="mt-3 block break-words text-sm leading-normal text-danger">{refund.failureReason}</Text> : null}</Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.refunds)}>Quay lại hoàn tiền</Button></Page>;
}

export default function RefundDetailPage() { return <ProtectedPage><RefundDetailContent /></ProtectedPage>; }
