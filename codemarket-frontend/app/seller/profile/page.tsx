"use client";

import { FormEvent, useEffect, useState } from "react";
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
        setToastType("error");
        setMessage(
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      const saved = await sellerApi.upsertProfile({ shopName, bio, avatarUrl });
      setProfile(saved);
      setToastType("success");
      setMessage(VI.SELLER.PRODUCT_UPDATED);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : VI.MESSAGES.SOMETHING_WENT_WRONG,
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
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
          <label className="grid gap-2">
            <span className="neo-label">URL ảnh đại diện</span>
            <Input
              value={avatarUrl}
              onChange={(event) => setAvatarUrl(event.target.value)}
              placeholder="https://..."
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
          disabled={saving}
        >
          {saving ? "Đang lưu..." : "Lưu hồ sơ"}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </div>
  );
}
