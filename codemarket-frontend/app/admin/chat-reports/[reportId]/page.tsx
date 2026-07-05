import { ChatReportDetail } from "@/components/admin/chat-report-detail";

type AdminChatReportDetailPageProps = {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ from?: string }>;
};

export default async function AdminChatReportDetailPage({
  params,
  searchParams,
}: AdminChatReportDetailPageProps) {
  const { reportId } = await params;
  const { from } = await searchParams;
  const backHref =
    typeof from === "string" && from.startsWith("/admin/chat-reports")
      ? from
      : "/admin/chat-reports";

  return <ChatReportDetail reportId={reportId} backHref={backHref} />;
}
