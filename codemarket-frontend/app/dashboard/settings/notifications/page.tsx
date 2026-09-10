import { NotificationPreferences } from "@/components/notifications/notification-preferences";
import { FollowedShopsManager } from "@/components/seller/followed-shops-manager";

export default function NotificationSettingsPage() {
  return (
    <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-8">
      <header className="neo-panel bg-acid p-5 sm:p-8">
        <p className="text-sm font-black uppercase">Tài khoản</p>
        <h1 className="neo-page-title mt-2">Cài đặt thông báo</h1>
        <p className="mt-2 max-w-3xl text-sm font-semibold sm:text-base">
          Quản lý email hệ thống và thông báo từ các gian hàng bạn đang theo dõi.
        </p>
        <p className="mt-2 max-w-3xl text-xs font-bold text-muted sm:text-sm">
          Một số thông báo quan trọng về tài khoản, thanh toán và bảo mật có thể
          là bắt buộc.
        </p>
      </header>

      <NotificationPreferences />
      <FollowedShopsManager embedded />
    </main>
  );
}
