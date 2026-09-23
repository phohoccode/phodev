"use client";

import { type FormEvent, useEffect, useState } from "react";
import { Loader2, Upload, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { apiRequest, getUserFacingErrorMessage } from "@/lib/api";
import { sellerApi } from "@/lib/seller";

export function BecomeSellerForm() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [shopName, setShopName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/become-seller");
      return;
    }
    if (user.hasSellerProfile) {
      router.replace("/seller/profile");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!avatar) {
      setAvatarPreview("");
      return;
    }
    const preview = URL.createObjectURL(avatar);
    setAvatarPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [avatar]);

  function handleAvatarChange(file?: File) {
    setMessage("");
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setMessage("Ảnh đại diện cửa hàng tối đa 2MB.");
      return;
    }

    setAvatar(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      await sellerApi.becomeSeller({ shopName, bio, avatar });
      await apiRequest("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const currentUser = await refreshUser();
      if (!currentUser?.hasSellerProfile) {
        setMessage(
          "Hồ sơ người bán đã được tạo. Vui lòng tải lại trang nếu chưa được chuyển hướng.",
        );
        return;
      }
      router.push("/seller/profile");
    } catch (error) {
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tạo hồ sơ người bán."),
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Đang kiểm tra tài khoản...
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="neo-card bg-white p-5 md:p-6">
        <div className="grid min-w-0 gap-6">
          <div className="grid min-w-0 gap-3">
            <span className="neo-label">Ảnh đại diện cửa hàng</span>

            <div className="flex min-w-0 flex-col items-center gap-4 overflow-hidden border-2 border-black bg-paper p-4 shadow-brutal-sm sm:flex-row sm:items-center lg:p-5">
              <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden border-2 border-black bg-acid text-3xl font-black uppercase shadow-brutal-sm sm:h-28 sm:w-28 sm:text-4xl">
                {avatarPreview ? (
                  <ImageWithLoading
                    src={avatarPreview}
                    alt="Ảnh đại diện cửa hàng"
                    wrapperClassName="h-full w-full bg-acid"
                    className="h-full w-full object-cover"
                    fallbackContent={
                      shopName.trim().slice(0, 1).toUpperCase() || "S"
                    }
                  />
                ) : (
                  shopName.trim().slice(0, 1).toUpperCase() || "S"
                )}
              </div>

              <div className="w-full min-w-0 text-center sm:text-left">
                <p
                  className="block w-full max-w-full truncate text-base font-black"
                  title={avatar?.name}
                >
                  {avatar ? avatar.name : "Chưa chọn ảnh đại diện"}
                </p>

                <p className="mt-1 text-sm font-semibold text-muted">
                  Hỗ trợ PNG, JPG hoặc WEBP. Dung lượng tối đa 2MB.
                </p>

                <div className="mt-4 flex justify-center gap-2 sm:justify-start">
                  <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 border-2 border-black bg-acid px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal">
                    <Upload aria-hidden="true" className="h-4 w-4" />
                    Chọn ảnh
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(event) => {
                        handleAvatarChange(event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>

                  {avatar ? (
                    <button
                      type="button"
                      className="inline-flex h-11 items-center justify-center gap-2 border-2 border-black bg-white px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:bg-punch"
                      onClick={() => setAvatar(null)}
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                      Xóa ảnh
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <label className="grid gap-2">
            <span className="neo-label">Tên cửa hàng</span>
            <Input
              required
              minLength={3}
              value={shopName}
              onChange={(event) => setShopName(event.target.value)}
              placeholder="Ví dụ: CodeMarket Studio"
            />
          </label>

          <label className="grid gap-2">
            <span className="neo-label">Giới thiệu</span>
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              placeholder="Giới thiệu ngắn về cửa hàng, sản phẩm bạn bán hoặc thế mạnh của bạn..."
              className="min-h-36 resize-y border-2 border-black bg-white p-3 text-sm font-semibold outline-none shadow-brutal-sm focus:bg-acid"
            />
          </label>

          <Button
            type="submit"
            variant="pink"
            className="h-12 w-full"
            disabled={saving}
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus aria-hidden="true" className="h-4 w-4" />
            )}
            {saving ? "Đang tạo hồ sơ..." : "Tạo hồ sơ người bán"}
          </Button>
        </div>
      </form>
      <Toast message={message} type="error" />
    </>
  );
}
