import { AuthGate } from "@/components/auth/auth-gate";
import { ChatRoom } from "@/components/chat/chat-room";

type MessagesDetailPageProps = {
  params: Promise<{ conversationId: string }>;
};

export default async function MessagesDetailPage({
  params,
}: MessagesDetailPageProps) {
  const { conversationId } = await params;

  return (
    <AuthGate>
      <ChatRoom conversationId={conversationId} backHref="/messages" />
    </AuthGate>
  );
}
