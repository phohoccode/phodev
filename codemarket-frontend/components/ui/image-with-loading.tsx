"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ImgHTMLAttributes,
  type ReactNode,
} from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

type ImageWithLoadingProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "src"
> & {
  src?: string | null;
  wrapperClassName?: string;
  fallbackSrc?: string;
  fallbackContent?: ReactNode;
};

export function ImageWithLoading({
  src,
  alt,
  className,
  wrapperClassName,
  fallbackSrc = "/placeholder-product.png",
  fallbackContent,
  loading = "lazy",
  decoding = "async",
  onLoad,
  onError,
  ...props
}: ImageWithLoadingProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const skeletonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(true);

  const hideSkeletonAfterFade = useCallback(() => {
    if (skeletonTimerRef.current) {
      clearTimeout(skeletonTimerRef.current);
    }

    skeletonTimerRef.current = setTimeout(() => {
      setShowSkeleton(false);
    }, 280);
  }, []);

  const markLoaded = useCallback(() => {
    setLoaded(true);
    hideSkeletonAfterFade();
  }, [hideSkeletonAfterFade]);

  useEffect(() => {
    if (skeletonTimerRef.current) {
      clearTimeout(skeletonTimerRef.current);
    }

    setCurrentSrc(src || fallbackSrc);
    setLoaded(false);
    setFailed(false);
    setShowSkeleton(true);
  }, [fallbackSrc, src]);

  const showFallbackContent = failed && Boolean(fallbackContent);

  useEffect(() => {
    const image = imgRef.current;

    if (!image || showFallbackContent) return;

    if (image.complete && image.naturalWidth > 0) {
      markLoaded();
    }
  }, [currentSrc, markLoaded, showFallbackContent]);

  useEffect(() => {
    return () => {
      if (skeletonTimerRef.current) {
        clearTimeout(skeletonTimerRef.current);
      }
    };
  }, []);

  return (
    <span
      className={cn(
        "relative block overflow-hidden bg-zinc-200",
        wrapperClassName,
      )}
    >
      {showSkeleton && !showFallbackContent ? (
        <span
          aria-hidden="true"
          className={cn(
            "image-skeleton-shimmer absolute inset-0 z-0 bg-zinc-200 transition-opacity duration-300",
            loaded ? "opacity-0" : "opacity-100",
          )}
        />
      ) : null}

      {showFallbackContent ? (
        <span className="absolute inset-0 z-10 grid place-items-center">
          {fallbackContent}
        </span>
      ) : (
        <img
          {...props}
          ref={imgRef}
          src={currentSrc}
          alt={alt}
          loading={loading}
          decoding={decoding}
          className={cn(
            "relative z-10 transition-opacity duration-300",
            loaded ? "opacity-100" : "opacity-0",
            className,
          )}
          onLoad={(event) => {
            markLoaded();
            onLoad?.(event);
          }}
          onError={(event) => {
            if (fallbackContent) {
              setFailed(true);
              markLoaded();
              onError?.(event);
              return;
            }

            if (currentSrc !== fallbackSrc) {
              setCurrentSrc(fallbackSrc);
              setLoaded(false);
              setShowSkeleton(true);
              return;
            }

            setFailed(true);
            markLoaded();
            onError?.(event);
          }}
        />
      )}

      {failed && !fallbackContent ? (
        <span className="absolute inset-0 z-20 grid place-items-center bg-zinc-200 text-black">
          <ImageOff aria-hidden="true" className="h-6 w-6" />
        </span>
      ) : null}
    </span>
  );
}
