"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { getUserFacingErrorMessage } from "@/lib/api";
import { useAuth } from "@/components/auth/auth-provider";
import { googleLoginUrl, login } from "@/lib/auth";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const googleFailed = searchParams.get("google") === "failed";
  const blockedError = searchParams.get("error") === "account_blocked";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!email.includes("@")) {
      setError(VI.AUTH.EMAIL_INVALID);
      return;
    }

    if (password.length < 8) {
      setError(VI.AUTH.PASSWORD_TOO_SHORT);
      return;
    }

    setLoading(true);

    try {
      await login({ email, password });
      const user = await refreshUser();
      const requestedPath = safeNextPath(searchParams.get("next"));
      router.push(
        user?.role.name === "admin"
          ? requestedPath?.startsWith("/admin") ||
            requestedPath === "/account/connect-messenger"
            ? requestedPath
            : "/admin"
          : (requestedPath ?? "/dashboard"),
      );
    } catch (err) {
      setError(getUserFacingErrorMessage(err, VI.AUTH.INVALID_CREDENTIALS));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card p-6">
        <div className="flex items-center gap-3 border-b-2 border-black pb-4">
          <span className="grid h-12 w-12 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <LogIn className="h-6 w-6" />
          </span>
          <div>
            <h1 className="neo-section-title">{VI.AUTH.LOGIN}</h1>
            <p className="text-sm font-semibold text-muted">
              Truy cập tài khoản CodeMarket của bạn.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-2">
            <span className="neo-label">{VI.AUTH.EMAIL}</span>
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={VI.AUTH.EMAIL_PLACEHOLDER}
              autoComplete="email"
            />
          </label>
          <label className="grid gap-2">
            <span className="neo-label">{VI.AUTH.PASSWORD}</span>
            <PasswordInput
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={VI.AUTH.PASSWORD_TOO_SHORT}
              autoComplete="current-password"
            />
          </label>
        </div>

        {error ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            {error}
          </p>
        ) : null}

        {googleFailed ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            Đăng nhập bằng Google thất bại. Vui lòng thử lại.
          </p>
        ) : null}

        {blockedError ? (
          <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
            Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.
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
            <LogIn aria-hidden="true" className="h-4 w-4" />
          )}
          {loading ? VI.COMMON.LOADING : VI.AUTH.LOGIN}
        </Button>

        <a
          href={googleLoginUrl()}
          className="mt-3 flex h-12 w-full items-center justify-center border-2 border-black bg-white px-4 text-sm font-black uppercase text-black shadow-brutal transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-paper hover:shadow-brutal-lg"
        >
          Đăng nhập bằng Google
        </a>

        <p className="mt-4 text-center text-sm font-semibold text-muted">
          <Link
            href="/forgot-password"
            className="font-black text-black underline decoration-2 underline-offset-4"
          >
            Quên mật khẩu?
          </Link>
        </p>

        {error.includes("chưa xác thực email") ? (
          <p className="mt-3 text-center text-sm font-semibold text-muted">
            <Link
              href="/resend-verification-email"
              className="font-black text-black underline decoration-2 underline-offset-4"
            >
              Gửi lại email xác thực
            </Link>
          </p>
        ) : null}

        <p className="mt-4 text-center text-sm font-semibold text-muted">
          {VI.AUTH.DONT_HAVE_ACCOUNT}{" "}
          <Link
            href="/register"
            className="font-black text-black underline decoration-2 underline-offset-4"
          >
            {VI.AUTH.REGISTER}
          </Link>
        </p>
      </form>
      <Toast message={error} type="error" />
    </>
  );
}

function safeNextPath(value: string | null) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return undefined;
  }
  return value;
}
