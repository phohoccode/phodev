import type { Metadata } from "next";
import Link from "next/link";
import { BecomeSellerForm } from "@/components/seller/become-seller-form";
import { buildMetadata } from "@/lib/seo";

const description =
  "Tạo hồ sơ người bán để xây dựng gian hàng và bắt đầu đăng sản phẩm số trên PHODEV.STORE.";

export const metadata: Metadata = buildMetadata({
  title: "Trở thành người bán",
  description,
  path: "/become-seller",
  keywords: ["người bán", "gian hàng", "sản phẩm số", "source code"],
});

export default function BecomeSellerPage() {
  return (
    <main className="mx-auto max-w-5xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <header className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">
          Trung tâm người bán
        </p>
        <h1 className="mt-2 neo-page-title">Trở thành người bán</h1>
        <p className="mt-3 max-w-3xl font-semibold leading-7 text-black">
          {description}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <BecomeSellerForm />

        <aside className="neo-card bg-paper p-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-black uppercase text-black">
            Trước khi bắt đầu
          </h2>
          <ul className="mt-4 grid gap-3 text-sm font-semibold leading-6 text-muted">
            <li>Chọn tên cửa hàng rõ ràng để khách hàng nhận biết gian hàng.</li>
            <li>Giới thiệu ngắn về sản phẩm hoặc thế mạnh của bạn.</li>
            <li>Chỉ đăng sản phẩm bạn sở hữu hoặc có quyền phân phối.</li>
          </ul>
          <Link
            href="/seller-policy"
            className="mt-5 inline-flex font-black uppercase underline decoration-4 underline-offset-4"
          >
            Xem chính sách người bán
          </Link>
        </aside>
      </div>
    </main>
  );
}
