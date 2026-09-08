"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, UserCheck, UserPlus } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { sellersApi } from "@/lib/sellers";

type SellerFollowPanelProps = {
  sellerId: string;
  sellerSlug: string;
  shopName: string;
  totalProducts: number;
  averageRating: number | null;
  totalSales: number;
  initialFollowerCount: number;
};

type FollowStateStatus = "loading" | "ready" | "error";

export function SellerFollowPanel({
  sellerId,
  sellerSlug,
  shopName,
  totalProducts,
  averageRating,
  totalSales,
  initialFollowerCount,
}: SellerFollowPanelProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [following, setFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(initialFollowerCount);
  const [status, setStatus] = useState<FollowStateStatus>("loading");
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const userId = user?.id;
  const isOwnShop = Boolean(
    user?.sellerProfileId && user.sellerProfileId === sellerId,
  );

  const loadFollowState = useCallback(async () => {
    setStatus("loading");
    try {
      const result = await sellersApi.followState(sellerId);
      setFollowing(result.following);
      setFollowerCount(result.followerCount);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [sellerId]);

  useEffect(() => {
    if (authLoading) return;
    if (!userId || isOwnShop) {
      setFollowing(false);
      setStatus("ready");
      return;
    }

    let active = true;
    setStatus("loading");
    sellersApi
      .followState(sellerId)
      .then((result) => {
        if (!active) return;
        setFollowing(result.following);
        setFollowerCount(result.followerCount);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });

    return () => {
      active = false;
    };
  }, [authLoading, isOwnShop, sellerId, userId]);

  function showToast(message: string, type: "success" | "error") {
    setToastType(type);
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  async function toggleFollow() {
    if (!userId) {
      router.push(
        `/login?next=${encodeURIComponent(`/sellers/${sellerSlug}`)}`,
      );
      return;
    }
    if (pending || status !== "ready" || isOwnShop) return;

    setPending(true);
    try {
      const result = following
        ? await sellersApi.unfollow(sellerId)
        : await sellersApi.follow(sellerId);
      setFollowing(result.following);
      setFollowerCount(result.followerCount);
      showToast(
        result.following
          ? `Đã theo dõi ${shopName}.`
          : `Đã bỏ theo dõi ${shopName}.`,
        "success",
      );
    } catch {
      showToast(
        "Không thể cập nhật trạng thái theo dõi. Vui lòng thử lại.",
        "error",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="w-full md:w-auto md:min-w-[34rem]">
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          <Stat label="Sản phẩm" value={totalProducts} />
          <Stat
            label="Đánh giá"
            value={
              averageRating === null ? "Chưa có" : averageRating.toFixed(1)
            }
          />
          <Stat label="Đã bán" value={totalSales} />
          <Stat label="Người theo dõi" value={followerCount} />
        </div>

        {!isOwnShop ? (
          <div className="mt-3 flex justify-stretch sm:justify-end">
            {authLoading || status === "loading" ? (
              <div
                aria-label="Đang tải trạng thái theo dõi"
                className="h-12 w-full animate-pulse border-2 border-black bg-surface sm:w-48"
                role="status"
              />
            ) : status === "error" ? (
              <Button
                type="button"
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={loadFollowState}
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Thử lại
              </Button>
            ) : (
              <Button
                type="button"
                variant={following ? "secondary" : "yellow"}
                className="w-full sm:w-auto"
                onClick={toggleFollow}
                disabled={pending}
              >
                {pending ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                ) : following ? (
                  <UserCheck aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <UserPlus aria-hidden="true" className="h-4 w-4" />
                )}
                {pending
                  ? "Đang xử lý..."
                  : following
                    ? "Đang theo dõi"
                    : "Theo dõi"}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <Toast message={toast} type={toastType} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="truncate text-xs font-black uppercase text-muted">
        {label}
      </p>
      <p className="text-lg font-black text-black tabular-nums sm:text-xl">
        {value}
      </p>
    </div>
  );
}
