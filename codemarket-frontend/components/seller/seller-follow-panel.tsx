"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, UserCheck, UserPlus } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { sellersApi } from "@/lib/sellers";
import type {
  ShopFollowPreferenceKey,
  ShopFollowPreferences,
} from "@/types/shop-follow";
import { ShopFollowPreferenceControls } from "./shop-follow-preference-controls";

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

const EMPTY_PREFERENCES: ShopFollowPreferences = {
  notifyNewProducts: false,
  notifyVouchers: false,
  emailEnabled: false,
};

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
  const [preferences, setPreferences] =
    useState<ShopFollowPreferences>(EMPTY_PREFERENCES);
  const [followerCount, setFollowerCount] = useState(initialFollowerCount);
  const [status, setStatus] = useState<FollowStateStatus>("loading");
  const [followPending, setFollowPending] = useState(false);
  const [pendingPreferences, setPendingPreferences] = useState<
    ShopFollowPreferenceKey[]
  >([]);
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
      setPreferences(result.preferences);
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
      setPreferences(EMPTY_PREFERENCES);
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
        setPreferences(result.preferences);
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
    if (followPending || status !== "ready" || isOwnShop) return;

    setFollowPending(true);
    try {
      const result = following
        ? await sellersApi.unfollow(sellerId)
        : await sellersApi.follow(sellerId);
      setFollowing(result.following);
      setPreferences(result.preferences);
      setFollowerCount(result.followerCount);
      showToast(
        result.following
          ? `Đã theo dõi ${shopName}. Email được bật mặc định và có thể tắt bên dưới.`
          : `Đã bỏ theo dõi ${shopName}.`,
        "success",
      );
    } catch {
      showToast(
        "Không thể cập nhật trạng thái theo dõi. Vui lòng thử lại.",
        "error",
      );
    } finally {
      setFollowPending(false);
    }
  }

  async function updatePreference(
    key: ShopFollowPreferenceKey,
    value: boolean,
  ) {
    if (pendingPreferences.includes(key) || !following) return;
    setPendingPreferences((current) => [...current, key]);
    try {
      const result = await sellersApi.updateFollowPreferences(sellerId, {
        [key]: value,
      });
      setPreferences((current) => ({
        ...current,
        [key]: result.preferences[key],
      }));
      const label =
        key === "notifyNewProducts"
          ? "thông báo sản phẩm mới"
          : key === "notifyVouchers"
            ? "thông báo voucher"
            : "email";
      showToast(
        `Đã ${value ? "bật" : "tắt"} ${label} từ ${shopName}.`,
        "success",
      );
    } catch {
      showToast(
        "Không thể cập nhật cài đặt thông báo. Vui lòng thử lại.",
        "error",
      );
    } finally {
      setPendingPreferences((current) =>
        current.filter((pendingKey) => pendingKey !== key),
      );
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
          <div className="mt-3 flex flex-col items-stretch gap-2 sm:items-end">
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
                disabled={followPending || pendingPreferences.length > 0}
              >
                {followPending ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                ) : following ? (
                  <UserCheck aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <UserPlus aria-hidden="true" className="h-4 w-4" />
                )}
                {followPending
                  ? "Đang xử lý..."
                  : following
                    ? "Đang theo dõi"
                    : "Theo dõi"}
              </Button>
            )}
            {status === "ready" && following ? (
              <div className="w-full border-2 border-black bg-white p-2 shadow-brutal-sm sm:max-w-xl">
                <ShopFollowPreferenceControls
                  idPrefix={`storefront-${sellerId}`}
                  preferences={preferences}
                  pendingKeys={pendingPreferences}
                  onChange={updatePreference}
                />
              </div>
            ) : null}
            {status === "ready" && !following ? (
              <p className="max-w-sm text-left text-xs font-bold text-muted sm:text-right">
                Theo dõi để nhận thông báo trên web và email về sản phẩm, ưu đãi
                mới. Bạn có thể thay đổi từng loại bất kỳ lúc nào.
              </p>
            ) : null}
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
