"use client";

import { usePathname } from "next/navigation";
import { AnnouncementPopup } from "@/components/announcement/announcement-popup";
import { AuthProvider } from "@/components/auth/auth-provider";
import { ChatSocketProvider } from "@/components/providers/chat-socket-provider";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { MaintenanceBanner } from "@/components/maintenance/maintenance-banner";
import { NotificationProvider } from "@/components/notifications/notification-provider";

export function ApplicationShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/maintenance") {
    return <>{children}</>;
  }

  return (
    <AuthProvider>
      <ChatSocketProvider>
        <NotificationProvider>
          <AnnouncementPopup />
          <Header />
          <MaintenanceBanner />
          <main>{children}</main>
          <Footer />
        </NotificationProvider>
      </ChatSocketProvider>
    </AuthProvider>
  );
}
