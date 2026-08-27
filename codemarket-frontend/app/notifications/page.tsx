import type { Metadata } from "next";
import { AuthGate } from "@/components/auth/auth-gate";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata("Thông báo");

export default function NotificationsPage() {
  return (
    <AuthGate>
      <NotificationCenter />
    </AuthGate>
  );
}
