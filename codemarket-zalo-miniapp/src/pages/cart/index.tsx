import { useEffect, useState, useSyncExternalStore } from "react";
import { Box, Button, Page, Text, useNavigate } from "zmp-ui";
import { ProductImage } from "@/components/marketplace";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { cartApi, getCachedCart, refreshCart, setCachedCart, subscribeCart, type CartItem } from "@/services/cart";
import { formatCurrency } from "@/utils/format";
import { userFacingErrorMessage } from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

function CartContent() {
  const navigate = useNavigate(); const cart = useSyncExternalStore(subscribeCart, getCachedCart, getCachedCart); const [loading, setLoading] = useState(!cart); const [error, setError] = useState<string>(); const [pending, setPending] = useState<string>();
  const load = () => { setLoading(true); setError(undefined); refreshCart().then(() => setLoading(false), (reason: unknown) => { setError(userFacingErrorMessage(reason)); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  const remove = (item: CartItem) => { if (pending) return; setPending(item.id); setError(undefined); cartApi.removeItem(item.id).then(setCachedCart, (reason: unknown) => setError(userFacingErrorMessage(reason))).then(() => setPending(undefined)); };
  const clear = () => { if (pending || !cart?.items.length) return; setPending("clear"); setError(undefined); cartApi.clear().then(setCachedCart, (reason: unknown) => setError(userFacingErrorMessage(reason))).then(() => setPending(undefined)); };
  return <Page className="mini-page"><div className="cart-header"><div>{cart?.items.length ? <span className="cart-header__count">{cart.items.length} sản phẩm trong giỏ</span> : null}</div>{cart?.items.length ? <Button size="small" variant="tertiary" loading={pending === "clear"} onClick={clear}>Xóa tất cả</Button> : null}</div>{loading ? <LoadingState variant="list" label="Đang tải giỏ hàng..." /> : error && !cart ? <ErrorState message={error} onRetry={load} /> : cart?.items.length ? <><div className="cart-list">{cart.items.map((item) => <div className="cart-item" key={item.id}><ProductImage src={item.product.thumbnailUrl} alt={item.product.title} /><div className="cart-item__body"><button type="button" className="cart-item__title" onClick={() => navigate(ROUTES.productDetail(item.product.slug))}>{item.product.title}</button><Text size="small" className="market-muted">{item.product.seller?.shopName ?? "PHODEV.STORE"}</Text><Text className="market-product-card__price">{formatCurrency(item.lineTotal)}</Text>{(item.product.status && item.product.status !== "approved") || item.product.deletedAt ? <Text size="small" className="cart-item__warning">Sản phẩm không còn khả dụng</Text> : null}</div><Button size="small" variant="tertiary" loading={pending === item.id} onClick={() => remove(item)}>Xóa</Button></div>)}</div><Box className="section-card cart-summary"><Text>Tạm tính <strong>{formatCurrency(cart.subtotal)}</strong></Text>{cart.discountTotal > 0 ? <Text>Giảm giá <strong>-{formatCurrency(cart.discountTotal)}</strong></Text> : null}<Text className="cart-summary__total">Tổng <strong>{formatCurrency(cart.total)}</strong></Text><Button fullWidth onClick={() => navigate(ROUTES.checkout)}>Tiếp tục thanh toán</Button></Box>{error ? <Text className="auth-card__error">{error}</Text> : null}</> : <Box className="section-card"><EmptyState title="Giỏ hàng đang trống" message="Khám phá sản phẩm phù hợp với công việc của bạn." /><Button fullWidth onClick={() => navigate(ROUTES.products)}>Khám phá sản phẩm</Button></Box>}</Page>;
}

export default function CartPage() { return <ProtectedPage><CartContent /></ProtectedPage>; }
