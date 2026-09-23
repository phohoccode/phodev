"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Link2, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { confirmMessengerLink } from "@/lib/messenger-account-link";
import { getUserFacingErrorMessage } from "@/lib/api";

const TOKEN_KEY = "codemarket_messenger_link_token";
const POST_AUTH_PATH_KEY = "codemarket_post_auth_path";

export function MessengerLinkConfirmation() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<
    "READY" | "SUBMITTING" | "DONE" | "ERROR"
  >("READY");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const queryToken = searchParams.get("token")?.trim();
    if (queryToken) {
      sessionStorage.setItem(TOKEN_KEY, queryToken);
      window.history.replaceState({}, "", "/account/connect-messenger");
      setToken(queryToken);
    } else {
      setToken(sessionStorage.getItem(TOKEN_KEY));
    }
  }, [searchParams]);

  useEffect(() => {
    if (authLoading || user || !token) return;
    sessionStorage.setItem(POST_AUTH_PATH_KEY, "/account/connect-messenger");
    router.replace("/login?next=%2Faccount%2Fconnect-messenger");
  }, [authLoading, router, token, user]);

  async function confirm() {
    if (!token || !user) return;
    setStatus("SUBMITTING");
    setMessage("");
    try {
      await confirmMessengerLink(token);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(POST_AUTH_PATH_KEY);
      setStatus("DONE");
      setMessage(
        "Tài khoản đã được liên kết. Bạn có thể quay lại Messenger để tiếp tục.",
      );
    } catch (error) {
      setStatus("ERROR");
      setMessage(
        getUserFacingErrorMessage(
          error,
          "Không thể liên kết tài khoản. Vui lòng yêu cầu một liên kết mới trong Messenger.",
        ),
      );
    }
  }

  function cancel() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(POST_AUTH_PATH_KEY);
    router.replace("/dashboard");
  }

  if (authLoading || (!user && token)) {
    return (
      <div className="neo-card bg-white p-6 font-black">
        Đang kiểm tra phiên đăng nhập…
      </div>
    );
  }

  return (
    <section className="neo-card bg-white p-6 sm:p-8">
      <p className="text-sm font-black uppercase">Facebook Messenger</p>
      <h1 className="neo-page-title mt-2">Liên kết tài khoản CodeMarket</h1>
      {status === "DONE" ? (
        <p className="mt-5 border-2 border-black bg-acid p-4 font-bold">
          {message}
        </p>
      ) : (
        <>
          <p className="mt-4 font-semibold text-muted">
            Xác nhận để Messenger chỉ có thể đọc trạng thái đơn hàng, thanh toán
            và hoàn tiền thuộc tài khoản đang đăng nhập. Bot không thể thay đổi
            hoặc thực hiện giao dịch.
          </p>
          <p className="mt-3 text-sm font-bold">
            Tài khoản: {user?.email ?? "Chưa đăng nhập"}
          </p>
          {!token ? (
            <p className="mt-4 border-2 border-black bg-punch p-4 font-bold">
              Liên kết thiếu token hoặc đã bị xóa khỏi trình duyệt. Hãy yêu cầu
              liên kết mới trong Messenger.
            </p>
          ) : null}
          {message ? (
            <p className="mt-4 border-2 border-black bg-punch p-4 font-bold">
              {message}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={confirm}
              disabled={!token || !user || status === "SUBMITTING"}
            >
              {status === "SUBMITTING" ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 aria-hidden="true" className="h-4 w-4" />
              )}
              {status === "SUBMITTING" ? "Đang liên kết…" : "Xác nhận liên kết"}
            </Button>
            <Button
              variant="ghost"
              onClick={cancel}
              disabled={status === "SUBMITTING"}
            >
              Hủy
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
