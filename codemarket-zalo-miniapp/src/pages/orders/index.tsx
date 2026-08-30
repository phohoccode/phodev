import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { checkoutApi, type OrderSummary } from "@/services/checkout";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";

function OrdersContent() {
  const navigate = useNavigate(); const [orders, setOrders] = useState<OrderSummary[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string>();
  const load = () => { setLoading(true); checkoutApi.getOrders().then((value) => { setOrders(value); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải đơn mua."); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  return <Page className="mini-page"><Text.Title size="large">Đơn mua</Text.Title>{loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={load} /> : orders.length ? <div className="order-list">{orders.map((order) => <button type="button" className="order-card" key={order.id} onClick={() => navigate(ROUTES.orderDetail(order.id))}><Box><Text className="order-card__number">{order.orderNumber}</Text><Text size="small" className="market-muted">{order.items.length} sản phẩm · {order.status === "paid" ? "Đã thanh toán" : order.status === "pending" ? "Đang chờ thanh toán" : order.status === "cancelled" ? "Đã hủy" : "Đã hoàn tiền"}</Text></Box><Text className="market-product-card__price">{formatCurrency(order.total)}</Text></button>)}</div> : <Box className="section-card"><EmptyState title="Chưa có đơn hàng" message="Đơn mua của bạn sẽ hiển thị tại đây." /><Button fullWidth onClick={() => navigate(ROUTES.products)}>Khám phá sản phẩm</Button></Box>}</Page>;
}

export default function OrdersPage() { return <ProtectedPage><OrdersContent /></ProtectedPage>; }
