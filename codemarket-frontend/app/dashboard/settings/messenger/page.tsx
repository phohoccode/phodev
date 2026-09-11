import { MessengerConnections } from "@/components/messenger/messenger-connections";

export default function MessengerSettingsPage() {
  return (
    <main className="mx-auto max-w-4xl px-3 py-6 sm:px-6 sm:py-8">
      <header className="neo-panel bg-acid p-5 sm:p-8">
        <p className="text-sm font-black uppercase">Tài khoản</p>
        <h1 className="neo-page-title mt-2">Kết nối Messenger</h1>
        <p className="mt-2 font-semibold">
          Quản lý quyền đọc đơn hàng, thanh toán và hoàn tiền qua trợ lý
          Messenger.
        </p>
      </header>
      <MessengerConnections />
    </main>
  );
}
