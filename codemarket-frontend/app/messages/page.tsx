import { AuthGate } from "@/components/auth/auth-gate";
import { ConversationList } from "@/components/chat/conversation-list";

export default function MessagesPage() {
  return (
    <AuthGate>
      <ConversationList basePath="/messages" />
    </AuthGate>
  );
}
