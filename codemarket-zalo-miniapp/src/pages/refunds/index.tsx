import { useEffect, useState } from "react";
import { Box, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";

const labels: Record<string, string> = { REQUESTED: "Đang chờ xử lý", APPROVED: "Đã được duyệt", COMPLETED: "Đã hoàn tiền", REJECTED: "Đã từ chối", FAILED: "Cần xử lý thêm" };
function RefundsContent() { const navigate = useNavigate(); const [items, setItems] = useState<RefundSummary[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string>(); const load = () => { setLoading(true); refundsApi.list().then((page) => { setItems(page.items); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải yêu cầu hoàn tiền."); setLoading(false); }); }; useEffect(() => { load(); }, []); return <Page className="mini-page"><Text.Title size="large">Yêu cầu hoàn tiền</Text.Title>{loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={load} /> : items.length ? <div className="order-list">{items.map((item) => <button className="order-card" type="button" key={item.id} onClick={() => navigate(ROUTES.refundDetail(item.id))}><Box><Text className="order-card__number">{labels[item.status] ?? "Đang cập nhật"}</Text><Text size="small" className="market-muted">{new Date(item.requestedAt).toLocaleDateString("vi-VN")} · {item.reason}</Text></Box><Text className="market-product-card__price">{formatCurrency(item.amount)}</Text></button>)}</div> : <EmptyState title="Chưa có yêu cầu hoàn tiền" message="Các yêu cầu của bạn sẽ hiển thị tại đây." />}</Page>; }
export default function RefundsPage() { return <ProtectedPage><RefundsContent /></ProtectedPage>; }
