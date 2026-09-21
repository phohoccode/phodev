import Link from "next/link";
import { Code2 } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { VI } from "@/lib/i18n/vi";

export function Footer() {
  return (
    <footer className="mt-12 border-t-2 border-black bg-paper text-black">
      <div className="mx-auto grid max-w-[90rem] gap-5 px-3 py-6 sm:gap-8 sm:px-6 sm:py-8 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:px-8 lg:py-10">
        <div>
          <div className="flex items-center gap-2 text-lg font-black uppercase">
            <span className="grid h-10 w-10 place-items-center border-2 border-black bg-acid text-black shadow-brutal-sm">
              <Code2 className="h-5 w-5" />
            </span>
            {APP_NAME}
          </div>
          <p className="mt-5 max-w-md text-sm font-semibold leading-6 text-muted">
            Nơi mua bán mã nguồn, template, plugin, dashboard, công cụ máy chủ
            và sản phẩm số cho lập trình viên.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-black uppercase text-black">
            {VI.NAV.PRODUCTS}
          </h3>
          <div className="mt-4 grid gap-2 text-sm font-semibold text-muted">
            <Link className="hover:underline" href="/products">
              {VI.NAV.PRODUCTS}
            </Link>
            <Link className="hover:underline" href="/products?category=nextjs">
              {VI.NAV.NEXTJS}
            </Link>
            <Link
              className="hover:underline"
              href="/products?category=backend-scripts"
            >
              {VI.FOOTER.BACKEND_SCRIPTS}
            </Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-black uppercase text-black">
            {VI.NAV.MY_ACCOUNT}
          </h3>
          <div className="mt-4 grid gap-2 text-sm font-semibold text-muted">
            <Link className="hover:underline" href="/login">
              {VI.AUTH.LOGIN}
            </Link>
            <Link className="hover:underline" href="/register">
              {VI.AUTH.REGISTER}
            </Link>
            <Link className="hover:underline" href="/seller">
              {VI.NAV.SELLER_CENTER}
            </Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-black uppercase text-black">
            Chính sách
          </h3>
          <div className="mt-4 grid gap-2 text-sm font-semibold text-muted">
            <Link className="hover:underline" href="/terms">
              Điều khoản sử dụng
            </Link>
            <Link className="hover:underline" href="/privacy">
              Quyền riêng tư
            </Link>
            <Link className="hover:underline" href="/refund-policy">
              Hoàn tiền
            </Link>
            <Link className="hover:underline" href="/seller-policy">
              Người bán
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
