import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate, useParams } from "zmp-ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { getSeller, type MarketplaceSellerProfile } from "@/services/marketplace";
import { userFacingErrorMessage } from "@/services/api/errors";

export default function SellerDetailPage() {
  const { slug } = useParams<{ slug: string }>(); const navigate = useNavigate(); const [seller, setSeller] = useState<MarketplaceSellerProfile>(); const [loading, setLoading] = useState(true); const [error, setError] = useState<string>();
  const load = () => { if (!slug) return; const controller = new AbortController(); setLoading(true); getSeller(slug, controller.signal).then((value) => { setSeller(value); setLoading(false); }, (reason: unknown) => { if (!controller.signal.aborted) { setError(userFacingErrorMessage(reason)); setLoading(false); } }); return controller; };
  useEffect(() => { const controller = load(); return () => controller?.abort(); }, [slug]);
  const cardClass = "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  if (loading) return <Page className="min-h-page w-full min-w-0"><LoadingState /></Page>;
  if (error) return <Page className="min-h-page w-full min-w-0"><ErrorState message={error} onRetry={load} /></Page>;
  if (!seller) return <Page className="min-h-page w-full min-w-0"><EmptyState title="Không tìm thấy gian hàng" /></Page>;
  return <Page className="min-h-page w-full min-w-0"><Box className={`${cardClass} text-center`}><div className="mx-auto mb-3 inline-flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-brand text-[26px] font-bold text-white">{seller.shopName.charAt(0).toUpperCase()}</div><Text.Title size="large">{seller.shopName}</Text.Title><Text className="mt-1.5 flex flex-wrap items-center justify-center gap-1 text-xs leading-tight text-muted"><span aria-hidden="true"><Icon icon="zi-star-solid" size={14} /></span> {seller.averageRating.toFixed(1)} · {seller.totalProducts} sản phẩm · {seller.totalSales} lượt bán</Text>{seller.bio ? <Text className="mt-2.5 block whitespace-pre-wrap break-words leading-relaxed text-ink-soft">{seller.bio}</Text> : null}</Box><Button variant="secondary" fullWidth onClick={() => navigate(-1)}>Quay lại</Button></Page>;
}
