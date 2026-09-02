import { useEffect, useState } from "react";
import { Icon } from "zmp-ui";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  onLoad?: () => void;
  onError?: () => void;
}

export function ProductImage({
  src,
  alt,
  className = "",
  loading = "lazy",
  onLoad,
  onError,
}: ProductImageProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => setFailed(!src), [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1 overflow-hidden bg-[linear-gradient(145deg,#eef3f8,#e4eaf1)] text-xs font-medium leading-tight text-muted ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon icon="zi-add-photo" />
        <span>Sản phẩm</span>
      </div>
    );
  }

  return (
    <img
      className={`block max-w-full ${className}`}
      src={src ?? undefined}
      alt={alt}
      loading={loading}
      onLoad={onLoad}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
    />
  );
}
