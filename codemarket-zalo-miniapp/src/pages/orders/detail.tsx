import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { checkoutApi, type OrderSummary } from "@/services/checkout";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";

function OrderDetailContent() {
  const { id } = useParams<{ id: string }>(); const navigate = useNavigate(); const [order, setOrder] = useState<OrderSummary>(); const [loading, setLoading] = useState(true); const [error, setError] = useState<string>();
  const load = () => { if (!id) return; setLoading(true); checkoutApi.getOrder(id).then((value) => { setOrder(value); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải đơn hàng."); setLoading(false); }); };
  useEffect(() => { load(); }, [id]);
  if (loading) return <Page className="mini-page"><LoadingState /></Page>;
  if (error) return <Page className="mini-page"><ErrorState message={error} onRetry={load} /></Page>;
  if (!order) return <Page className="mini-page"><EmptyState title="Không tìm thấy đơn hàng" /></Page>;
  return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Đơn hàng {order.orderNumber}</Text.Title><Text className="market-muted">Trạng thái: {({ pending: "Đang chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" }[order.status] ?? "Chưa xác định")}</Text>{order.items.map((item) => <div className="checkout-item" key={item.id}><Text>{item.productTitle}</Text><Text className="market-product-card__price">{formatCurrency(item.totalPrice)}</Text></div>)}<Text className="cart-summary__total">Tổng cộng <strong>{formatCurrency(order.total)}</strong></Text></Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>Quay lại đơn mua</Button></Page>;
}

export default function OrderDetailPage() { return <ProtectedPage><OrderDetailContent /></ProtectedPage>; }
