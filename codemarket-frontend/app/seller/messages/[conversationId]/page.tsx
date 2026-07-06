import { ChatRoom } from "@/components/chat/chat-room";

type SellerMessageDetailPageProps = {
  params: Promise<{ conversationId: string }>;
};

export default async function SellerMessageDetailPage({
  params,
}: SellerMessageDetailPageProps) {
  const { conversationId } = await params;

  return (
    <ChatRoom conversationId={conversationId} backHref="/seller/messages" />
  );
}
