"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, RefreshCw } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";

export default function SellerDetailError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-3 py-12 sm:px-6 lg:px-8">
      <section className="neo-panel bg-paper p-6 text-center sm:p-10">
        <AlertTriangle
          className="mx-auto h-12 w-12 text-punch"
          aria-hidden="true"
        />
        <h1 className="mt-5 neo-section-title">Không thể tải gian hàng</h1>
        <p className="mx-auto mt-3 max-w-xl font-semibold leading-7 text-muted">
          Thông tin gian hàng đang tạm thời không khả dụng. Vui lòng thử lại sau
          ít phút.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={reset}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Thử lại
          </Button>
          <Link href="/products" className={buttonClassName("secondary")}>
            Xem sản phẩm
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
