import { useEffect, useState } from "react";
import { Icon } from "zmp-ui";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
}

export function ProductImage({ src, alt, className = "", loading = "lazy" }: ProductImageProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => setFailed(!src), [src]);

  if (failed) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1 overflow-hidden bg-[linear-gradient(145deg,#eef3f8,#e4eaf1)] text-xs font-medium leading-tight text-[#93a2b5] ${className}`} role="img" aria-label={alt}>
        <Icon icon="zi-add-photo" />
        <span>Sản phẩm</span>
      </div>
    );
  }

  return <img className={`block max-w-full ${className}`} src={src ?? undefined} alt={alt} loading={loading} onError={() => setFailed(true)} />;
}
