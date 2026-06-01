"use client";

import { useEffect, useState } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { verifyEmail } from "@/lib/auth";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [message, setMessage] = useState("Đang xác thực email...");
  const [error, setError] = useState("");

  useEffect(() => {
    async function run() {
      if (!token) {
        setError("Thiếu token xác thực email.");
        setMessage("");
        return;
      }
      try {
        const result = await verifyEmail(token);
        setMessage(result.message);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Xác thực email thất bại.",
        );
        setMessage("");
      }
    }
    void run();
  }, [token]);

  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md neo-card bg-white p-6">
        <h1 className="text-3xl font-black uppercase text-black">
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
