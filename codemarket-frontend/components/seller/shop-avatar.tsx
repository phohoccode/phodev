"use client";

import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { mediaUrl } from "@/lib/constants";
import { cn } from "@/lib/utils";

type ShopAvatarProps = {
  shopName?: string | null;
  avatarUrl?: string | null;
  size?: "md" | "lg";
  className?: string;
};

const sizes = {
  md: "h-20 w-20 text-3xl",
  lg: "h-28 w-28 text-4xl",
};

export function ShopAvatar({
  shopName,
  avatarUrl,
  size = "md",
  className,
}: ShopAvatarProps) {
  const src = mediaUrl(avatarUrl);
  const initial = shopName?.trim().slice(0, 1).toUpperCase() || "S";

  return (
    <div
      className={cn(
        "relative grid aspect-square shrink-0 place-items-center overflow-hidden border-2 border-black bg-acid font-black uppercase text-black shadow-brutal",
        sizes[size],
        className,
      )}
    >
      {src ? (
        <ImageWithLoading
          src={src}
          alt={shopName || "Gian hàng"}
          wrapperClassName="h-full w-full bg-acid"
          className="h-full w-full object-cover"
          fallbackContent={initial}
        />
      ) : (
        initial
      )}
    </div>
  );
}
