import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { refundStatusLabel, refundStatusVariant } from "@/utils/status";

function RefundsContent() {
  const navigate = useNavigate();
  const [items, setItems] = useState<RefundSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const load = () => { setLoading(true); setError(undefined); refundsApi.list(1, 20).then((result) => { setItems(result.items); setPage(result.page); setHasNext(result.hasNext); setLoading(false); }, (reason: unknown) => { setError(getUserFacingErrorMessage(reason, "Không thể tải yêu cầu hoàn tiền. Vui lòng thử lại.")); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  const loadMore = () => { if (loadingMore || !hasNext) return; setLoadingMore(true); refundsApi.list(page + 1, 20).then((result) => { setItems((current) => { const ids = new Set(current.map((item) => item.id)); return [...current, ...result.items.filter((item) => !ids.has(item.id))]; }); setPage(result.page); setHasNext(result.hasNext); }, (reason: unknown) => { setError(getUserFacingErrorMessage(reason, "Không thể tải thêm yêu cầu. Vui lòng thử lại.")); }).finally(() => setLoadingMore(false)); };
  const cardClass = "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass = "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  return <Page className="min-h-page w-full min-w-0"><div className="mb-5 mt-1"><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">Hỗ trợ sau mua</span><Text className="block text-3xl font-semibold leading-tight">Theo dõi yêu cầu.</Text><Text className="mt-1.5 block leading-relaxed text-ink-soft">Theo dõi các yêu cầu hoàn tiền bạn đã gửi.</Text></div>{loading ? <LoadingState variant="list" /> : error ? <ErrorState message={error} onRetry={load} /> : items.length ? <><div className="grid gap-2.5">{items.map((item) => <button className="flex w-full min-w-0 flex-wrap items-start justify-between gap-3 rounded-mini-md border border-line bg-surface p-4 text-left text-ink shadow-mini-row xs:flex-nowrap xs:items-center" type="button" key={item.id} onClick={() => navigate(ROUTES.refundDetail(item.id))}><Box className="min-w-0 flex-1 basis-full xs:basis-auto"><Text className="block text-sm font-semibold leading-tight text-ink-soft">Yêu cầu hoàn tiền</Text><Text size="small" className="mt-1 block line-clamp-2 overflow-hidden break-words text-base font-medium leading-tight">{item.reason}</Text><Text size="small" className={mutedClass}>{formatDate(item.requestedAt)}</Text><div className="mt-3"><StatusBadge label={refundStatusLabel(item.status)} variant={refundStatusVariant(item.status)} /></div></Box><div className="ml-auto flex shrink-0 items-center gap-1 xs:ml-0"><Text className="max-w-full truncate text-base font-semibold leading-tight tabular-nums text-brand-strong">{formatCurrency(item.amount)}</Text><span className="text-xl text-muted" aria-hidden="true"><Icon icon="zi-chevron-right" size={18} /></span></div></button>)}</div>{hasNext ? <Button className="mt-3.5" fullWidth loading={loadingMore} onClick={loadMore}>Tải thêm yêu cầu</Button> : null}</> : <Box className={cardClass}><EmptyState title="Chưa có yêu cầu hoàn tiền" message="Các yêu cầu của bạn sẽ hiển thị tại đây." /></Box>}</Page>;
}

export default function RefundsPage() { return <ProtectedPage><RefundsContent /></ProtectedPage>; }
