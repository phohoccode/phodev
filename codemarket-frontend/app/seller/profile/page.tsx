"use client";

import { FormEvent, useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { ShopAvatar } from "@/components/seller/shop-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { sellerApi } from "@/lib/seller";
import { formatStatus } from "@/lib/utils";
import type { SellerProfile } from "@/types/seller";

export default function SellerProfilePage() {
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [shopName, setShopName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await sellerApi.getProfile();
        if (data) {
          setProfile(data);
          setShopName(data.shopName);
          setBio(data.bio ?? "");
          setAvatarUrl(data.avatarUrl ?? "");
        }
      } catch (error) {
        showToast(
          "error",
          error instanceof Error
            ? error.message
            : VI.MESSAGES.SOMETHING_WENT_WRONG,
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  function showToast(type: "success" | "error", text: string) {
    setToastType(type);
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2600);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      const saved = await sellerApi.upsertProfile({ shopName, bio, avatarUrl });
      setProfile(saved);
      setAvatarUrl(saved.avatarUrl ?? "");
      showToast("success", VI.SELLER.PRODUCT_UPDATED);
    } catch (error) {
      showToast(
        "error",
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(file?: File) {
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("error", "Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showToast("error", "Ảnh đại diện không được vượt quá 2MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const saved = await sellerApi.uploadProfileAvatar(file);
      setProfile(saved);
      setAvatarUrl(saved.avatarUrl ?? "");
      showToast("success", "Đã cập nhật ảnh đại diện.");
    } catch (error) {
      showToast(
        "error",
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.SELLER.SELLER_PROFILE}
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          {VI.NAV.PROFILE}
        </h1>
      </div>

      {loading ? (
        <div className="neo-card mb-6 bg-white p-6 font-black uppercase">
          {VI.DASHBOARD.LOADING_SELLER_PROFILE}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="neo-card bg-white p-5">
        <div className="mb-5 flex flex-col gap-4 border-2 border-black bg-paper p-4 shadow-brutal-sm sm:flex-row sm:items-center">
          <ShopAvatar shopName={shopName} avatarUrl={avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="neo-label">Ảnh đại diện gian hàng</p>
            <p className="mt-1 text-sm font-semibold text-muted">
              Hỗ trợ JPG, PNG, WEBP. Tối đa 2MB.
            </p>
          </div>
          <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 border-2 border-black bg-acid px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal focus-within:bg-acid">
            <Upload className="h-4 w-4" />
            {uploadingAvatar ? "Đang tải..." : "Thay ảnh"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploadingAvatar}
              onChange={(event) => {
                void handleAvatarChange(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="neo-label">Tên shop</span>
            <Input
              required
              minLength={3}
              value={shopName}
              onChange={(event) => setShopName(event.target.value)}
            />
          </label>
        </div>

        <label className="mt-4 grid gap-2">
          <span className="neo-label">Giới thiệu</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            className="min-h-32 border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
          />
        </label>
        <p className="mt-4 border-2 border-black bg-paper p-3 text-sm font-black shadow-brutal-sm">
          Trạng thái: {profile ? formatStatus(profile.status) : "chưa tạo"}
        </p>
        <Button
          type="submit"
          variant="yellow"
          className="mt-5 w-full"
          disabled={saving || uploadingAvatar}
        >
          {saving ? "Đang lưu..." : "Lưu hồ sơ"}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </div>
  );
}
