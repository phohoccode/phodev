import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { PurchaseActions } from "@/components/post-purchase/purchase-actions";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { purchasesApi, type OrderSummary } from "@/services/post-purchase";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";

const statusLabels: Record<string, string> = { pending: "Đang chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" };
function dateLabel(value?: string | null) { return value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật"; }

function OrderDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderSummary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const load = () => { if (!id) return; setLoading(true); setError(undefined); purchasesApi.get(id).then((value) => { setOrder(value); setLoading(false); }, (reason: unknown) => { setError(reason instanceof Error ? reason.message : "Không thể tải đơn hàng."); setLoading(false); }); };
  useEffect(() => { load(); }, [id]);
  if (loading) return <Page className="mini-page"><LoadingState /></Page>;
  if (error) return <Page className="mini-page"><ErrorState message={error} onRetry={load} /></Page>;
  if (!order) return <Page className="mini-page"><EmptyState title="Không tìm thấy đơn hàng" /></Page>;
  return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Đơn hàng {order.orderNumber}</Text.Title><Text size="small" className="market-muted">Tạo lúc {dateLabel(order.createdAt)}{order.paidAt ? ` · Thanh toán lúc ${dateLabel(order.paidAt)}` : ""}</Text><Text className="order-status">{statusLabels[order.status] ?? "Chưa xác định"}</Text></Box>{order.items.map((item) => <Box className="section-card" key={item.id}><Text.Title size="normal">{item.productTitle}</Text.Title><Text size="small" className="market-muted">{item.quantity} sản phẩm · Đơn giá {formatCurrency(item.unitPrice)}</Text>{item.discountAmount ? <Text size="small" className="market-muted">Đã giảm {formatCurrency(item.discountAmount)}</Text> : null}{item.seller?.shopName ? <Text size="small" className="market-muted">Người bán: {item.seller.shopName}</Text> : null}<PurchaseActions orderId={order.id} orderItemId={item.id} productId={item.productId} productTitle={item.productTitle} paid={order.status === "paid"} refund={item.refund} /></Box>)}<Box className="section-card cart-summary"><Text>Tạm tính <strong>{formatCurrency(order.subtotal)}</strong></Text><Text>Giảm giá <strong>-{formatCurrency(order.discountTotal)}</strong></Text><Text className="cart-summary__total">Tổng cộng <strong>{formatCurrency(order.total)}</strong></Text></Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>Quay lại đơn mua</Button></Page>;
}

export default function OrderDetailPage() { return <ProtectedPage><OrderDetailContent /></ProtectedPage>; }
