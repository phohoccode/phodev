"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { forgotPassword } from "@/lib/auth";
import { getUserFacingErrorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!email.includes("@")) {
      setError("Email không hợp lệ.");
      return;
    }

    setLoading(true);
    try {
      await forgotPassword(email);
      setMessage("Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.");
    } catch (err) {
      setError(
        getUserFacingErrorMessage(
          err,
          "Không thể gửi hướng dẫn đặt lại mật khẩu. Vui lòng thử lại.",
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
        <h1 className="neo-section-title">Quên mật khẩu</h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-muted">
          Nhập email tài khoản. Nếu email tồn tại, hệ thống sẽ gửi hướng dẫn đặt
          lại mật khẩu.
        </p>

        <label className="mt-5 grid gap-2">
          <span className="neo-label">Email</span>
          <Input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="user@example.com"
            autoComplete="email"
          />
        </label>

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
            <Mail aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? "Đang gửi..." : "Gửi hướng dẫn"}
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
