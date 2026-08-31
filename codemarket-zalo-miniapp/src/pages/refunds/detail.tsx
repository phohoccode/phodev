import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { refundStatusLabel, refundStatusVariant } from "@/utils/status";

function RefundDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [refund, setRefund] = useState<RefundSummary>();
  const [error, setError] = useState<string>();
  useEffect(() => { if (id) refundsApi.get(id).then(setRefund, (reason: unknown) => setError(reason instanceof Error ? reason.message : "Không thể tải yêu cầu hoàn tiền.")); }, [id]);
  if (error) return <Page className="mini-page"><ErrorState message={error} /></Page>;
  if (!refund) return <Page className="mini-page"><LoadingState /></Page>;
  return <Page className="mini-page"><div className="page-intro"><span className="page-intro__eyebrow">Hỗ trợ sau mua</span><Text className="page-intro__title">Thông tin yêu cầu.</Text></div><Box className="section-card"><div className="section-heading"><div><span className="section-heading__title">Trạng thái yêu cầu</span><span className="section-heading__copy">Gửi lúc {formatDateTime(refund.requestedAt)}</span></div><StatusBadge label={refundStatusLabel(refund.status)} variant={refundStatusVariant(refund.status)} /></div><Text className="checkout-total">{formatCurrency(refund.amount)}</Text><Text className="market-description">{refund.reason}</Text>{refund.failureReason ? <Text className="auth-card__error">{refund.failureReason}</Text> : null}</Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.refunds)}>Quay lại hoàn tiền</Button></Page>;
}

export default function RefundDetailPage() { return <ProtectedPage><RefundDetailContent /></ProtectedPage>; }
