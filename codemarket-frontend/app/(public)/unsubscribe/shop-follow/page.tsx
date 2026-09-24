"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, MailX } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { shopFollowEmailApi } from "@/lib/sellers";

type ViewState =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "confirm"; shopName: string }
  | { status: "success"; shopName: string };

function ShopFollowUnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<ViewState>({ status: "loading" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setState({ status: "invalid" });
      return;
    }
    shopFollowEmailApi
      .previewUnsubscribe(token)
      .then((result) => {
        if (!active) return;
        if (!result.valid) setState({ status: "invalid" });
        else if (!result.emailEnabled)
          setState({ status: "success", shopName: result.shopName });
        else setState({ status: "confirm", shopName: result.shopName });
      })
      .catch(() => {
        if (active) setState({ status: "invalid" });
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function unsubscribe() {
    if (state.status !== "confirm" || submitting) return;
    setSubmitting(true);
    try {
      const result = await shopFollowEmailApi.unsubscribe(token);
      if (!result.success) setState({ status: "invalid" });
      else setState({ status: "success", shopName: result.shopName });
    } catch {
      setState({ status: "invalid" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-3 py-8 sm:px-6 lg:px-8">
      <section className="mx-auto w-full max-w-xl border-3 border-black bg-white p-6 shadow-brutal sm:p-8">
        <div className="mb-5 inline-flex border-3 border-black bg-acid px-4 py-2 text-lg font-black shadow-brutal-sm">
          &lt;/&gt; PHODEV.STORE
        </div>

        {state.status === "loading" ? (
          <div className="flex items-center gap-3 py-8 font-black uppercase">
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
            Đang kiểm tra liên kết...
          </div>
        ) : state.status === "invalid" ? (
          <div>
            <h1 className="neo-section-title">Liên kết không còn hợp lệ</h1>
            <p className="mt-4 font-bold text-muted">
              Liên kết có thể đã hết hạn hoặc không đúng. Không có cài đặt nào
              được thay đổi.
            </p>
            <Link href="/" className={buttonClassName("secondary", "mt-6")}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Về trang chủ
            </Link>
          </div>
        ) : state.status === "success" ? (
          <div>
            <MailX aria-hidden="true" className="mb-4 h-10 w-10" />
            <h1 className="neo-section-title">Đã tắt email</h1>
            <p className="mt-4 font-bold">
              Email từ gian hàng <strong>{state.shopName}</strong> đã được tắt.
            </p>
            <p className="mt-2 text-sm font-bold text-muted">
              Bạn vẫn đang theo dõi gian hàng và tiếp tục nhận thông báo trên
              web.
            </p>
            <Link href="/" className={buttonClassName("secondary", "mt-6")}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Về trang chủ
            </Link>
          </div>
        ) : (
          <div>
            <h1 className="neo-section-title">Tắt email theo dõi?</h1>
            <p className="mt-4 font-bold">
              Bạn sẽ không còn nhận email về sản phẩm và ưu đãi mới từ{" "}
              <strong>{state.shopName}</strong>.
            </p>
            <p className="mt-2 text-sm font-bold text-muted">
              Bạn vẫn tiếp tục theo dõi gian hàng và nhận thông báo trên web.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link href="/" className={buttonClassName("secondary", "flex-1")}>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Giữ email
              </Link>
              <Button
                type="button"
                variant="yellow"
                className="flex-1"
                disabled={submitting}
                onClick={unsubscribe}
              >
                {submitting ? (
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <MailX aria-hidden="true" className="h-4 w-4" />
                )}
                {submitting ? "Đang tắt email..." : "Tắt email"}
              </Button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default function ShopFollowUnsubscribePage() {
  return (
    <Suspense fallback={null}>
      <ShopFollowUnsubscribeContent />
    </Suspense>
  );
}
