import { useEffect, useState } from "react";
import { Box, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { formatCurrency, formatDate } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { refundStatusLabel, refundStatusVariant } from "@/utils/status";

function RefundsContent() {
  const navigate = useNavigate();
  const [items, setItems] = useState<RefundSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = () => { setLoading(true); setError(undefined); refundsApi.list().then((page) => { setItems(page.items); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải yêu cầu hoàn tiền."); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  return <Page className="mini-page"><div className="page-intro"><span className="page-intro__eyebrow">Hỗ trợ sau mua</span><Text className="page-intro__title">Theo dõi yêu cầu.</Text><Text className="page-intro__copy">Theo dõi các yêu cầu hoàn tiền bạn đã gửi.</Text></div>{loading ? <LoadingState variant="list" /> : error ? <ErrorState message={error} onRetry={load} /> : items.length ? <div className="order-list">{items.map((item) => <button className="order-card" type="button" key={item.id} onClick={() => navigate(ROUTES.refundDetail(item.id))}><Box><Text className="order-card__number">Yêu cầu hoàn tiền</Text><Text size="small" className="order-card__product">{item.reason}</Text><Text size="small" className="market-muted">{formatDate(item.requestedAt)}</Text><StatusBadge label={refundStatusLabel(item.status)} variant={refundStatusVariant(item.status)} /></Box><div><Text className="market-product-card__price">{formatCurrency(item.amount)}</Text><span className="order-card__arrow" aria-hidden="true">›</span></div></button>)}</div> : <Box className="section-card"><EmptyState title="Chưa có yêu cầu hoàn tiền" message="Các yêu cầu của bạn sẽ hiển thị tại đây." /></Box>}</Page>;
}

export default function RefundsPage() { return <ProtectedPage><RefundsContent /></ProtectedPage>; }
