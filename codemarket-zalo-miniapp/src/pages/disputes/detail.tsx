import { useEffect, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { disputesApi, type Dispute } from "@/services/post-purchase";
import { ROUTES } from "@/constants/routes";
import { disputeStatusLabel, disputeStatusVariant } from "@/utils/status";

function DisputeDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [dispute, setDispute] = useState<Dispute>();
  const [error, setError] = useState<string>();
  useEffect(() => { if (id) disputesApi.get(id).then(setDispute, (reason: unknown) => setError(reason instanceof Error ? reason.message : "Không thể tải tranh chấp.")); }, [id]);
  if (error) return <Page className="mini-page"><ErrorState message={error} /></Page>;
  if (!dispute) return <Page className="mini-page"><LoadingState /></Page>;
  return <Page className="mini-page"><div className="page-intro"><span className="page-intro__eyebrow">Hỗ trợ sau mua</span><Text className="page-intro__title">Thông tin trao đổi.</Text></div><Box className="section-card"><div className="section-heading"><div><span className="section-heading__title">{dispute.product?.title ?? dispute.orderItem?.productTitle ?? "Sản phẩm"}</span><span className="section-heading__copy">Gửi lúc {new Date(dispute.createdAt).toLocaleString("vi-VN")}</span></div><StatusBadge label={disputeStatusLabel(dispute.status)} variant={disputeStatusVariant(dispute.status)} /></div><Text className="market-description">{dispute.description}</Text></Box><Box className="section-card"><Text.Title size="normal">Trao đổi</Text.Title>{dispute.comments?.length ? dispute.comments.map((comment) => <div className="market-review" key={comment.id}><Text size="small"><strong>{comment.senderName ?? (comment.senderRole === "buyer" ? "Bạn" : "Bộ phận hỗ trợ")}</strong> · {comment.createdAt ? new Date(comment.createdAt).toLocaleString("vi-VN") : ""}</Text><Text className="market-description">{comment.message}</Text>{comment.attachments?.length ? <div className="attachment-grid">{comment.attachments.map((attachment) => <div className="attachment-file" key={attachment.id}><Text className="attachment-file__name">{attachment.originalName}</Text><Button size="small" variant="secondary" onClick={() => { disputesApi.attachment(dispute.id, attachment.id).then((blob) => { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = attachment.originalName; document.body.appendChild(link); link.click(); link.remove(); globalThis.setTimeout(() => URL.revokeObjectURL(url), 30_000); }, () => setError("Không thể mở tệp đính kèm.")); }}>Mở tệp</Button></div>)}</div> : null}</div>) : <EmptyState title="Chưa có trao đổi" message="Bộ phận hỗ trợ sẽ cập nhật tại đây." />}</Box>{error ? <Text className="auth-card__error">{error}</Text> : null}<Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.disputes)}>Quay lại tranh chấp</Button></Page>;
}

export default function DisputeDetailPage() { return <ProtectedPage><DisputeDetailContent /></ProtectedPage>; }
