import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { getSeller, type MarketplaceSellerProfile } from "@/services/marketplace";
import { userFacingErrorMessage } from "@/services/api/errors";

export default function SellerDetailPage() {
  const { slug } = useParams<{ slug: string }>(); const navigate = useNavigate(); const [seller, setSeller] = useState<MarketplaceSellerProfile>(); const [loading, setLoading] = useState(true); const [error, setError] = useState<string>();
  const load = () => { if (!slug) return; const controller = new AbortController(); setLoading(true); getSeller(slug, controller.signal).then((value) => { setSeller(value); setLoading(false); }, (reason: unknown) => { if (!controller.signal.aborted) { setError(userFacingErrorMessage(reason)); setLoading(false); } }); return controller; };
  useEffect(() => { const controller = load(); return () => controller?.abort(); }, [slug]);
  if (loading) return <Page className="mini-page"><LoadingState /></Page>;
  if (error) return <Page className="mini-page"><ErrorState message={error} onRetry={load} /></Page>;
  if (!seller) return <Page className="mini-page"><EmptyState title="Không tìm thấy gian hàng" /></Page>;
  return <Page className="mini-page"><Box className="section-card market-seller-profile"><div className="market-seller-profile__avatar">{seller.shopName.charAt(0).toUpperCase()}</div><Text.Title size="large">{seller.shopName}</Text.Title><Text className="market-muted">★ {seller.averageRating.toFixed(1)} · {seller.totalProducts} sản phẩm · {seller.totalSales} lượt bán</Text>{seller.bio ? <Text className="market-description">{seller.bio}</Text> : null}</Box><Button variant="secondary" fullWidth onClick={() => navigate(-1)}>Quay lại</Button></Page>;
}
