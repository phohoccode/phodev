"use client";

import { useEffect } from "react";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();

  useEffect(() => {
    async function run() {
      if (searchParams.get("success") !== "true") {
        router.replace("/login");
        return;
      }

      const user = await refreshUser();
      router.replace(
        user
          ? user.role.name === "admin"
            ? "/admin"
            : "/dashboard"
          : "/login",
      );
    }

    void run();
  }, [refreshUser, router, searchParams]);

  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-[90rem] items-center px-3 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div className="mx-auto w-full max-w-md neo-card bg-white p-6 text-center font-black uppercase">
        Đang hoàn tất đăng nhập...
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={<div className="p-6 font-black uppercase">Đang tải...</div>}
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
