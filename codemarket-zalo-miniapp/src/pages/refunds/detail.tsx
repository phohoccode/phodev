import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
const labels: Record<string, string> = { REQUESTED: "Đang chờ xử lý", APPROVED: "Đã được duyệt", COMPLETED: "Đã hoàn tiền", REJECTED: "Đã từ chối", FAILED: "Cần xử lý thêm" };
function RefundDetailContent() { const { id } = useParams<{ id: string }>(); const navigate = useNavigate(); const [refund, setRefund] = useState<RefundSummary>(); const [error, setError] = useState<string>(); useEffect(() => { if (id) refundsApi.get(id).then(setRefund, (reason: unknown) => setError(reason instanceof Error ? reason.message : "Không thể tải yêu cầu hoàn tiền.")); }, [id]); if (error) return <Page className="mini-page"><ErrorState message={error} /></Page>; if (!refund) return <Page className="mini-page"><LoadingState /></Page>; return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Chi tiết hoàn tiền</Text.Title><Text>Trạng thái: <strong>{labels[refund.status] ?? "Đang cập nhật"}</strong></Text><Text>Số tiền: <strong>{formatCurrency(refund.amount)}</strong></Text><Text className="market-muted">Gửi lúc {new Date(refund.requestedAt).toLocaleString("vi-VN")}</Text><Text className="market-description">{refund.reason}</Text>{refund.failureReason ? <Text className="auth-card__error">{refund.failureReason}</Text> : null}</Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.refunds)}>Quay lại hoàn tiền</Button></Page>; }
export default function RefundDetailPage() { return <ProtectedPage><RefundDetailContent /></ProtectedPage>; }
