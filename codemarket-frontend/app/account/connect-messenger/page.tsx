import type { Metadata } from "next";
import { Suspense } from "react";
import { MessengerLinkConfirmation } from "@/components/messenger/messenger-link-confirmation";

export const metadata: Metadata = {
  title: "Liên kết Messenger",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ConnectMessengerPage() {
  return (
    <main className="mx-auto min-h-[calc(100vh-8rem)] max-w-2xl px-3 py-10 sm:px-6">
      <Suspense
        fallback={
          <div className="neo-card bg-white p-6 font-black">Đang tải…</div>
        }
      >
        <MessengerLinkConfirmation />
      </Suspense>
    </main>
  );
}
