import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { PurchaseActions } from "@/components/post-purchase/purchase-actions";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { ProductImage } from "@/components/marketplace";
import { StatusBadge } from "@/components/status-badge";
import { purchasesApi, type OrderSummary } from "@/services/post-purchase";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { orderStatusLabel, orderStatusVariant } from "@/utils/status";

function dateLabel(value?: string | null) { return formatDateTime(value); }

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
  return <Page className="mini-page"><Box className="section-card"><Text.Title size="large">Đơn hàng {order.orderNumber}</Text.Title><Text size="small" className="market-muted">Tạo lúc {dateLabel(order.createdAt)}{order.paidAt ? ` · Thanh toán lúc ${dateLabel(order.paidAt)}` : ""}</Text><StatusBadge label={orderStatusLabel(order.status)} variant={orderStatusVariant(order.status)} /></Box>{order.items.map((item) => <Box className="section-card" key={item.id}><div className="checkout-item__main"><ProductImage src={undefined} alt={item.productTitle} /><div><Text.Title size="normal">{item.productTitle}</Text.Title><Text size="small" className="market-muted">{item.quantity} sản phẩm · Đơn giá {formatCurrency(item.unitPrice)}</Text></div></div>{item.discountAmount ? <Text size="small" className="market-muted">Đã giảm {formatCurrency(item.discountAmount)}</Text> : null}{item.seller?.shopName ? <Text size="small" className="market-muted">Người bán: {item.seller.shopName}</Text> : null}<PurchaseActions orderId={order.id} orderItemId={item.id} productId={item.productId} productTitle={item.productTitle} paid={order.status === "paid"} refund={item.refund} /></Box>)}<Box className="section-card cart-summary"><Text>Tạm tính <strong>{formatCurrency(order.subtotal)}</strong></Text><Text>Giảm giá <strong>-{formatCurrency(order.discountTotal)}</strong></Text><Text className="cart-summary__total">Tổng cộng <strong>{formatCurrency(order.total)}</strong></Text></Box><Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>Quay lại đơn mua</Button></Page>;
}

export default function OrderDetailPage() { return <ProtectedPage><OrderDetailContent /></ProtectedPage>; }
