"use client";

import { useEffect, useState } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { verifyEmail } from "@/lib/auth";
import { getUserFacingErrorMessage } from "@/lib/api";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [message, setMessage] = useState("Đang xác thực email...");
  const [error, setError] = useState("");

  useEffect(() => {
    async function run() {
      if (!token) {
        setError("Liên kết xác thực email không hợp lệ.");
        setMessage("");
        return;
      }
      try {
        await verifyEmail(token);
        setMessage("Email đã được xác thực. Bạn có thể đăng nhập.");
      } catch (err) {
        setError(
          getUserFacingErrorMessage(
            err,
            "Không thể xác thực email. Vui lòng thử lại.",
          ),
        );
        setMessage("");
      }
    }
    void run();
  }, [token]);

  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-3 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div className="mx-auto w-full max-w-md neo-card bg-white p-6">
        <h1 className="neo-section-title">
          Xác thực email
        </h1>
        <p
          className={`mt-4 border-2 border-black p-3 text-sm font-black text-black shadow-brutal-sm ${error ? "bg-punch" : "bg-acid"}`}
        >
          {error || message}
        </p>
        <Link
          href="/login"
          className={buttonClassName("yellow", "mt-5 w-full")}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Về đăng nhập
        </Link>
      </div>
      <Toast message={error || message} type={error ? "error" : "success"} />
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={<div className="p-6 font-black uppercase">Đang tải...</div>}
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
