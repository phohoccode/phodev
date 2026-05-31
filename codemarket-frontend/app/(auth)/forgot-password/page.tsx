import type { Metadata } from "next";
import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import { VI } from "@/lib/i18n/vi";

export const metadata: Metadata = {
  title: VI.AUTH.FORGOT_PASSWORD,
};

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md neo-card bg-white p-6">
        <h1 className="text-3xl font-black uppercase text-black">
          {VI.AUTH.FORGOT_PASSWORD}
        </h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-muted">
          Tính năng đặt lại mật khẩu qua email đang được phát triển. Vui lòng
          quay lại trang đăng nhập.
        </p>
        <Link
          href="/login"
          className={buttonClassName("yellow", "mt-5 w-full")}
        >
          {VI.AUTH.BACK_TO_LOGIN}
        </Link>
      </div>
    </div>
  );
}
