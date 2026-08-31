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
      <div className={`product-image product-image--fallback ${className}`} role="img" aria-label={alt}>
        <Icon icon="zi-add-photo" />
        <span>Sản phẩm</span>
      </div>
    );
  }

  return <img className={`product-image ${className}`} src={src ?? undefined} alt={alt} loading={loading} onError={() => setFailed(true)} />;
}
