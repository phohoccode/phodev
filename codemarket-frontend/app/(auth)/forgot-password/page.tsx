"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { forgotPassword } from "@/lib/auth";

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
      const result = await forgotPassword(email);
      setMessage(result.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể gửi hướng dẫn đặt lại mật khẩu.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-4 py-10 sm:px-6 lg:px-8">
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-md neo-card bg-white p-6"
      >
        <h1 className="text-3xl font-black uppercase text-black">
          Quên mật khẩu
        </h1>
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
          {loading ? "Đang gửi..." : "Gửi hướng dẫn"}
        </Button>
        <Link
          href="/login"
          className={buttonClassName("secondary", "mt-3 w-full")}
        >
          Về đăng nhập
        </Link>
      </form>
      <Toast message={error || message} type={error ? "error" : "success"} />
    </div>
  );
}
