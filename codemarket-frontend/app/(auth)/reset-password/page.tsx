"use client";

import { FormEvent, useState } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2 } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Toast } from "@/components/ui/toast";
import { resetPassword } from "@/lib/auth";
import { getUserFacingErrorMessage } from "@/lib/api";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!token) {
      setError("Thiếu token đặt lại mật khẩu.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Mật khẩu tối thiểu 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setLoading(true);
    try {
      const result = await resetPassword({
        token,
        newPassword,
        confirmPassword,
      });
      setMessage(result.message || "Đặt lại mật khẩu thành công.");
      window.setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setError(
        getUserFacingErrorMessage(
          err,
          "Không thể đặt lại mật khẩu. Vui lòng thử lại.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-3 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-md neo-card bg-white p-6"
      >
        <h1 className="neo-section-title">
          Đặt lại mật khẩu
        </h1>
        <div className="mt-5 grid gap-4">
          <label className="grid gap-2">
            <span className="neo-label">Mật khẩu mới</span>
            <PasswordInput
              required
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Xác nhận mật khẩu</span>
            <PasswordInput
              required
              minLength={8}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>
        </div>
        {message ? (
          <p className="mt-4 border-2 border-black bg-acid p-3 text-sm font-black text-black shadow-brutal-sm">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="yellow"
          className="mt-5 w-full"
          disabled={loading}
        >
          {loading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <KeyRound aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? "Đang xử lý..." : "Đặt lại mật khẩu"}
        </Button>
        <Link
          href="/login"
          className={buttonClassName("secondary", "mt-3 w-full")}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Về đăng nhập
        </Link>
      </form>
      <Toast message={error || message} type={error ? "error" : "success"} />
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={<div className="p-6 font-black uppercase">Đang tải...</div>}
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
