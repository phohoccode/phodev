import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState, SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { disputesApi, type Dispute } from "@/services/post-purchase";
import { ROUTES } from "@/constants/routes";
import { disputeStatusLabel, disputeStatusVariant } from "@/utils/status";
import { userFacingErrorMessage } from "@/services/api/errors";

function DisputeDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showError, showSuccess } = useAppSnackbar();
  const [dispute, setDispute] = useState<Dispute>();
  const [error, setError] = useState<string>();
  useEffect(() => { if (id) disputesApi.get(id).then(setDispute, (reason: unknown) => setError(userFacingErrorMessage(reason))); }, [id]);
  const cardClass = "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  if (error) return <Page className="min-h-page w-full min-w-0"><ErrorState message={error} /></Page>;
  if (!dispute) return <Page className="min-h-page w-full min-w-0"><LoadingState /></Page>;
  return <Page className="min-h-page w-full min-w-0"><div className="mb-5 mt-1"><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">Hỗ trợ sau mua</span><Text className="block text-3xl font-semibold leading-tight">Thông tin trao đổi.</Text></div><Box className={cardClass}><div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1 basis-44"><span className="block break-words [overflow-wrap:anywhere] text-lg font-semibold leading-tight">{dispute.product?.title ?? dispute.orderItem?.productTitle ?? "Sản phẩm"}</span><span className="mt-0.5 block break-words text-sm leading-tight text-muted">Gửi lúc {new Date(dispute.createdAt).toLocaleString("vi-VN")}</span></div><StatusBadge label={disputeStatusLabel(dispute.status)} variant={disputeStatusVariant(dispute.status)} /></div><Text className="mt-2.5 block whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-ink-soft">{dispute.description}</Text></Box><Box className={cardClass}><Text.Title size="normal">Trao đổi</Text.Title>{dispute.comments?.length ? dispute.comments.map((comment) => <div className="border-t border-line py-3 first:mt-2.5" key={comment.id}><Text size="small" className="break-words [overflow-wrap:anywhere]"><strong>{comment.senderName ?? (comment.senderRole === "buyer" ? "Bạn" : "Bộ phận hỗ trợ")}</strong> · {comment.createdAt ? new Date(comment.createdAt).toLocaleString("vi-VN") : ""}</Text><Text className="mt-2.5 block whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-ink-soft">{comment.message}</Text>{comment.attachments?.length ? <div className="mt-2.5 grid grid-cols-1 gap-2 xs:grid-cols-2">{comment.attachments.map((attachment) => <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[10px] bg-surface-muted p-2.5" key={attachment.id}><Text className="min-w-0 flex-1 truncate text-sm">{attachment.originalName}</Text><Button className="max-w-full shrink-0" size="small" variant="secondary" prefixIcon={<Icon icon={attachment.mimeType.startsWith("image/") ? "zi-photo" : "zi-file"} size={18} />} onClick={() => { disputesApi.attachment(dispute.id, attachment.id).then((blob) => { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = attachment.originalName; document.body.appendChild(link); link.click(); link.remove(); globalThis.setTimeout(() => URL.revokeObjectURL(url), 30_000); showSuccess(SNACKBAR_MESSAGES.attachmentReady, { dedupeKey: `attachment:ready:${attachment.id}` }); }, () => showError(SNACKBAR_MESSAGES.attachmentError, { dedupeKey: `attachment:error:${attachment.id}` })); }}>Mở tệp</Button></div>)}</div> : null}</div>) : <EmptyState title="Chưa có trao đổi" message="Bộ phận hỗ trợ sẽ cập nhật tại đây." />}</Box>{error ? <Text className="mt-3 block break-words text-sm leading-normal text-danger">{error}</Text> : null}<Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.disputes)}>Quay lại tranh chấp</Button></Page>;
}

export default function DisputeDetailPage() { return <ProtectedPage><DisputeDetailContent /></ProtectedPage>; }
