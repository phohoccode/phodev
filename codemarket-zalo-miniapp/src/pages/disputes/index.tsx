import { useEffect, useState } from "react";
import { Box, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { disputesApi, type Dispute } from "@/services/post-purchase";
import { ROUTES } from "@/constants/routes";
import { formatDate } from "@/utils/format";
import { disputeStatusLabel, disputeStatusVariant } from "@/utils/status";

function DisputesContent() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = () => { setLoading(true); setError(undefined); disputesApi.list().then((page) => { setItems(page.items); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải tranh chấp."); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  return <Page className="mini-page"><div className="page-intro"><span className="page-intro__eyebrow">Hỗ trợ sau mua</span><Text className="page-intro__title">Theo dõi hỗ trợ.</Text><Text className="page-intro__copy">Theo dõi quá trình hỗ trợ cho các vấn đề sau mua.</Text></div>{loading ? <LoadingState variant="list" /> : error ? <ErrorState message={error} onRetry={load} /> : items.length ? <div className="order-list">{items.map((item) => <button className="order-card" type="button" key={item.id} onClick={() => navigate(ROUTES.disputeDetail(item.id))}><Box><Text className="order-card__number">{item.product?.title ?? item.orderItem?.productTitle ?? "Sản phẩm"}</Text><Text size="small" className="order-card__product">{item.description}</Text><Text size="small" className="market-muted">{formatDate(item.createdAt)}</Text><StatusBadge label={disputeStatusLabel(item.status)} variant={disputeStatusVariant(item.status)} /></Box><span className="order-card__arrow" aria-hidden="true">›</span></button>)}</div> : <Box className="section-card"><EmptyState title="Chưa có tranh chấp" message="Các tranh chấp của bạn sẽ hiển thị tại đây." /></Box>}</Page>;
}

export default function DisputesPage() { return <ProtectedPage><DisputesContent /></ProtectedPage>; }
