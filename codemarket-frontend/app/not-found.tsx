import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { VI } from "@/lib/i18n/vi";

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] place-items-center px-3 py-6 text-center sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div className="neo-panel max-w-lg bg-acid p-6 sm:p-8">
        <p className="text-sm font-black uppercase text-black">404</p>
        <h1 className="mt-2 neo-page-title">
          {VI.MESSAGES.PAGE_NOT_FOUND}
        </h1>
        <p className="mt-3 text-sm font-bold text-black">
          Trang này không tồn tại hoặc đã được di chuyển.
        </p>
        <Link href="/" className={buttonClassName("pink", "mt-6")}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {VI.COMMON.BACK}
        </Link>
      </div>
    </div>
  );
}
