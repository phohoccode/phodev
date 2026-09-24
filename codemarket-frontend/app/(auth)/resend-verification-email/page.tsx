"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { resendVerificationEmail } from "@/lib/auth";
import { getUserFacingErrorMessage } from "@/lib/api";

export default function ResendVerificationEmailPage() {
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
      await resendVerificationEmail(email);
      setMessage("Nếu email hợp lệ, thư xác thực mới đã được gửi.");
    } catch (err) {
      setError(
        getUserFacingErrorMessage(
          err,
          "Không thể gửi lại email xác thực. Vui lòng thử lại.",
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
          Gửi lại email xác thực
        </h1>
        <label className="mt-5 grid gap-2">
          <span className="neo-label">Email</span>
          <Input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="user@example.com"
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
            <MailCheck aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? "Đang gửi..." : "Gửi lại email"}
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
