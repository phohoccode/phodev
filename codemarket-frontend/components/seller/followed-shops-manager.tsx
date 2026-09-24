"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Loader2,
  RotateCcw,
  Search,
  Store,
  UserMinus,
} from "lucide-react";
import { ShopFollowPreferenceControls } from "@/components/seller/shop-follow-preference-controls";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { sellersApi } from "@/lib/sellers";
import type {
  FollowedShopItem,
  ShopFollowPreferenceKey,
} from "@/types/shop-follow";

type LoadStatus = "loading" | "ready" | "error";

export function FollowedShopsManager({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const [items, setItems] = useState<FollowedShopItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [pendingBySeller, setPendingBySeller] = useState<
    Record<string, ShopFollowPreferenceKey[] | undefined>
  >({});
  const [unfollowPending, setUnfollowPending] = useState<
    Record<string, boolean>
  >({});
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const loadInitial = useCallback(async () => {
    setStatus("loading");
    try {
      const result = await sellersApi.following({ q: query || undefined });
      setItems(result.items);
      setNextCursor(result.nextCursor);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [query]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  function showToast(message: string, type: "success" | "error") {
    setToast(message);
    setToastType(type);
    window.setTimeout(() => setToast(""), 2800);
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setQuery(searchInput.trim());
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await sellersApi.following({
        cursor: nextCursor,
        q: query || undefined,
      });
      setItems((current) => {
        const existing = new Set(current.map((item) => item.seller.id));
        return [
          ...current,
          ...result.items.filter((item) => !existing.has(item.seller.id)),
        ];
      });
      setNextCursor(result.nextCursor);
    } catch {
      showToast("Không thể tải thêm gian hàng. Vui lòng thử lại.", "error");
    } finally {
      setLoadingMore(false);
    }
  }

  async function updatePreference(
    item: FollowedShopItem,
    key: ShopFollowPreferenceKey,
    value: boolean,
  ) {
    if (pendingBySeller[item.seller.id]?.includes(key)) return;
    setPendingBySeller((current) => ({
      ...current,
      [item.seller.id]: [...(current[item.seller.id] ?? []), key],
    }));
    try {
      const result = await sellersApi.updateFollowPreferences(item.seller.id, {
        [key]: value,
      });
      setItems((current) =>
        current.map((currentItem) =>
          currentItem.seller.id === item.seller.id
            ? {
                ...currentItem,
                preferences: {
                  ...currentItem.preferences,
                  [key]: result.preferences[key],
                },
              }
            : currentItem,
        ),
      );
      const label =
        key === "notifyNewProducts"
          ? "thông báo sản phẩm mới"
          : key === "notifyVouchers"
            ? "thông báo voucher"
            : "email";
      showToast(
        `Đã ${value ? "bật" : "tắt"} ${label} từ ${item.seller.displayName}.`,
        "success",
      );
    } catch {
      showToast(
        "Không thể cập nhật cài đặt thông báo. Vui lòng thử lại.",
        "error",
      );
    } finally {
      setPendingBySeller((current) => ({
        ...current,
        [item.seller.id]: (current[item.seller.id] ?? []).filter(
          (pendingKey) => pendingKey !== key,
        ),
      }));
    }
  }

  async function unfollow(item: FollowedShopItem) {
    if (
      pendingBySeller[item.seller.id]?.length ||
      unfollowPending[item.seller.id]
    )
      return;
    setUnfollowPending((current) => ({
      ...current,
      [item.seller.id]: true,
    }));
    try {
      await sellersApi.unfollow(item.seller.id);
      setItems((current) =>
        current.filter((entry) => entry.seller.id !== item.seller.id),
      );
      showToast(`Đã bỏ theo dõi ${item.seller.displayName}.`, "success");
    } catch {
      showToast(
        "Không thể cập nhật trạng thái theo dõi. Vui lòng thử lại.",
        "error",
      );
    } finally {
      setUnfollowPending((current) => ({
        ...current,
        [item.seller.id]: false,
      }));
    }
  }

  return (
    <section
      className={
        embedded
          ? "mt-10 border-t-4 border-black pt-8"
          : "mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
      }
      aria-labelledby={embedded ? "followed-shops-heading" : undefined}
    >
      <div className={embedded ? "" : "neo-panel bg-acid p-5 sm:p-6"}>
        <p className="text-sm font-black uppercase">
          {embedded ? "Cài đặt theo dõi" : "Tài khoản"}
        </p>
        {embedded ? (
          <h2
            id="followed-shops-heading"
            className="mt-2 text-2xl font-black sm:text-3xl"
          >
            Gian hàng đang theo dõi
          </h2>
        ) : (
          <h1 className="mt-2 neo-page-title">Gian hàng đang theo dõi</h1>
        )}
        <p className="mt-2 max-w-3xl text-sm font-semibold sm:text-base">
          {embedded
            ? "Chọn loại cập nhật bạn muốn nhận từ từng gian hàng."
            : "Theo dõi các gian hàng bạn quan tâm và chọn loại thông báo muốn nhận."}
        </p>
      </div>

      <form
        className="mt-5 flex gap-2"
        role="search"
        onSubmit={submitSearch}
      >
        <label htmlFor="followed-shop-search" className="sr-only">
          Tìm gian hàng đang theo dõi
        </label>
        <Input
          id="followed-shop-search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Tìm theo tên hoặc đường dẫn gian hàng"
          maxLength={100}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary">
          <Search aria-hidden="true" className="h-4 w-4" />
          Tìm gian hàng
        </Button>
      </form>

      <div className="mt-5" aria-live="polite">
        {status === "loading" ? (
          <FollowingSkeleton />
        ) : status === "error" ? (
          <div className="neo-card bg-white p-6 text-center" role="alert">
            <p className="font-black">
              Không thể tải danh sách gian hàng đang theo dõi.
            </p>
            <Button className="mt-4" variant="secondary" onClick={loadInitial}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="neo-card bg-white p-7 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <Store aria-hidden="true" className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-xl font-black">
              {query
                ? "Không tìm thấy gian hàng phù hợp."
                : "Bạn chưa theo dõi gian hàng nào."}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm font-semibold text-muted">
              {query
                ? "Thử một tên hoặc đường dẫn khác."
                : "Theo dõi gian hàng để cập nhật sản phẩm và ưu đãi mới."}
            </p>
            {!query ? (
              <Link
                href="/top-sellers"
                className={buttonClassName("yellow", "mt-5")}
              >
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
                Khám phá gian hàng
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const pendingKeys = pendingBySeller[item.seller.id] ?? [];
              const removing = Boolean(unfollowPending[item.seller.id]);
              return (
                <article
                  key={item.seller.id}
                  className="neo-card min-w-0 bg-white p-4 sm:p-5"
                  aria-busy={pendingKeys.length > 0 || removing}
                >
                  <div className="flex min-w-0 items-center gap-3 border-b-2 border-black pb-4">
                    <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden border-2 border-black bg-acid text-lg font-black shadow-brutal-sm">
                      {item.seller.avatarUrl ? (
                        <img
                          src={item.seller.avatarUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        item.seller.displayName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-black">
                        {item.seller.displayName}
                      </h2>
                      <p className="truncate text-sm font-semibold text-muted">
                        {item.seller.available
                          ? `/${item.seller.slug}`
                          : "Gian hàng hiện không công khai"}
                      </p>
                    </div>
                  </div>

                  <div className="py-4">
                    <ShopFollowPreferenceControls
                      idPrefix={`management-${item.seller.id}`}
                      compact
                      preferences={item.preferences}
                      pendingKeys={pendingKeys}
                      onChange={(key, value) =>
                        void updatePreference(item, key, value)
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-2 border-t-2 border-black pt-4 sm:flex-row sm:justify-end">
                    {item.seller.available ? (
                      <Link
                        href={`/sellers/${item.seller.slug}`}
                        className={buttonClassName(
                          "secondary",
                          "w-full sm:w-auto",
                        )}
                      >
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                        Xem gian hàng
                      </Link>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full sm:w-auto"
                      disabled={removing || pendingKeys.length > 0}
                      onClick={() => void unfollow(item)}
                    >
                      {removing ? (
                        <Loader2
                          aria-hidden="true"
                          className="h-4 w-4 animate-spin"
                        />
                      ) : (
                        <UserMinus aria-hidden="true" className="h-4 w-4" />
                      )}
                      {removing ? "Đang bỏ theo dõi..." : "Bỏ theo dõi"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {status === "ready" && nextCursor ? (
        <div className="mt-5 text-center">
          <Button
            type="button"
            variant="secondary"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : null}
            {loadingMore ? "Đang tải..." : "Tải thêm"}
          </Button>
        </div>
      ) : null}
      <Toast message={toast} type={toastType} />
    </section>
  );
}

function FollowingSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Đang tải gian hàng">
      {[0, 1].map((item) => (
        <div key={item} className="neo-card animate-pulse bg-white p-5">
          <div className="flex items-center gap-3 border-b-2 border-black pb-4">
            <div className="h-12 w-12 border-2 border-black bg-zinc-200" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-48 max-w-full bg-zinc-200" />
              <div className="h-4 w-28 bg-zinc-200" />
            </div>
          </div>
          <div className="grid gap-2 py-4 lg:grid-cols-3">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="h-16 border-2 border-black bg-zinc-100"
              />
            ))}
          </div>
          <div className="ml-auto h-11 w-full bg-zinc-200 sm:w-64" />
        </div>
      ))}
    </div>
  );
}
