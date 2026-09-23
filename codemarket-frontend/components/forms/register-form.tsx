"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Toast } from "@/components/ui/toast";
import { register } from "@/lib/auth";
import { getUserFacingErrorMessage } from "@/lib/api";

export function RegisterForm() {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (username && username.length < 3) {
      setError("Tên đăng nhập tối thiểu 3 ký tự.");
      return;
    }

    if (!email.includes("@")) {
      setError("Email không hợp lệ.");
      return;
    }

    if (password.length < 8) {
      setError("Mật khẩu tối thiểu 8 ký tự.");
      return;
    }

    setLoading(true);

    try {
      const result = await register({ fullName, username, email, password });
      setSuccess(
        result.message ||
          "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.",
      );
    } catch (err) {
      setError(
        getUserFacingErrorMessage(
          err,
          "Không thể tạo tài khoản. Vui lòng thử lại.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card p-6">
        <div className="flex items-center gap-3 border-b-2 border-black pb-4">
          <span className="grid h-12 w-12 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <UserPlus aria-hidden="true" className="h-6 w-6" />
          </span>
          <div>
            <h1 className="neo-section-title">Đăng ký</h1>
            <p className="text-sm font-semibold text-muted">Mua và tải xuống sản phẩm số.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-2">
            <span className="neo-label">Họ và tên</span>
            <Input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Người dùng CodeMarket" />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">Tên đăng nhập</span>
            <Input
              value={username}
              minLength={3}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="codemarket_user"
            />
          </label>
          <label className="grid gap-2">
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
          <label className="grid gap-2">
            <span className="neo-label">Mật khẩu</span>
            <PasswordInput
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
            />
          </label>
        </div>

        {error ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            {error}
          </p>
        ) : null}

        {success ? (
          <div className="mt-4 border-2 border-black bg-acid p-3 text-sm font-black text-black shadow-brutal-sm">
            <p>{success}</p>
            <Link
              href="/resend-verification-email"
              className="mt-2 inline-block underline decoration-2 underline-offset-4"
            >
              Gửi lại email xác thực
            </Link>
          </div>
        ) : null}

        <Button type="submit" variant="pink" className="mt-5 w-full" disabled={loading}>
          {loading ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <UserPlus aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? "Đang xử lý..." : "Tạo tài khoản"}
        </Button>

        <p className="mt-4 text-center text-sm font-semibold text-muted">
          Đã có tài khoản?{" "}
          <Link href="/login" className="font-black text-black underline decoration-2 underline-offset-4">
            Đăng nhập
          </Link>
        </p>
      </form>
      <Toast message={error || success} type={error ? "error" : "success"} />
    </>
  );
}
