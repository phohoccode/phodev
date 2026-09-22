"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Navigation, Thumbs } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/thumbs";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { ProductImageViewer } from "@/components/product/product-image-viewer";
import { mediaUrl } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ProductImage } from "@/types/product";

type ProductImageGalleryProps = {
  images?: ProductImage[];
  title: string;
};

export function ProductImageGallery({
  images = [],
  title,
}: ProductImageGalleryProps) {
  const [thumbsSwiper, setThumbsSwiper] = useState<SwiperInstance | null>(null);
  const [mainSwiper, setMainSwiper] = useState<SwiperInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const galleryImages =
    images.length > 0
      ? images
      : [
          {
            id: "placeholder",
            url: "/placeholder-product.png",
            alt: title,
            sortOrder: 0,
          },
        ];

  return (
    <section>
      <h2 className="mb-3 text-lg font-black uppercase text-black sm:text-xl">
        Ảnh demo sản phẩm
      </h2>
      <div className="relative">
        {galleryImages.length > 1 ? (
          <div className="lg:block hidden">
            <button
              type="button"
              className="gallery-prev absolute left-5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid"
              aria-label="Ảnh trước"
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="gallery-next absolute right-5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid"
              aria-label="Ảnh tiếp theo"
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        ) : null}

        <Swiper
          modules={[Navigation, Thumbs]}
          navigation={{ prevEl: ".gallery-prev", nextEl: ".gallery-next" }}
          thumbs={{
            swiper:
              thumbsSwiper && !thumbsSwiper.destroyed ? thumbsSwiper : null,
          }}
          onSwiper={setMainSwiper}
          onSlideChange={(swiper) => setActiveIndex(swiper.realIndex)}
          onClick={() => setViewerOpen(true)}
          className="overflow-hidden border-2 border-black bg-white"
        >
          {galleryImages.map((image, index) => (
            <SwiperSlide key={image.id}>
              <button
                type="button"
                className="relative block aspect-[16/10] w-full cursor-zoom-in bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-acid"
                aria-label={`Mở ảnh ${index + 1} ở chế độ toàn màn hình`}
                onClick={(event) => {
                  if (event.detail === 0) setViewerOpen(true);
                }}
              >
                <ImageWithLoading
                  src={mediaUrl(image.url)}
                  alt={image.alt || title}
                  wrapperClassName="h-full w-full"
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              </button>
            </SwiperSlide>
          ))}
        </Swiper>

        {galleryImages.length > 1 ? (
          <Swiper
            modules={[Thumbs]}
            watchSlidesProgress
            slidesPerView={3.2}
            spaceBetween={8}
            onSwiper={setThumbsSwiper}
            breakpoints={{
              640: { slidesPerView: 4 },
              1024: { slidesPerView: 5 },
            }}
            className="mt-3"
          >
            {galleryImages.map((image, index) => (
              <SwiperSlide key={`${image.id}-thumb`}>
                <button
                  type="button"
                  onClick={() => {
                    mainSwiper?.slideTo(index);
                    setActiveIndex(index);
                  }}
                  className={cn(
                    "relative h-20 w-full cursor-pointer overflow-hidden border-2 border-black bg-white shadow-brutal-sm transition sm:h-24",
                    index === activeIndex && "shadow-none",
                  )}
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-current={index === activeIndex ? "true" : undefined}
                >
                  <ImageWithLoading
                    src={mediaUrl(image.url)}
                    alt={image.alt || title}
                    wrapperClassName="h-full w-full"
                    className="h-full w-full object-cover"
                  />
                  {index === activeIndex ? (
                    <span className="absolute z-10 bottom-1 left-1 border-2 border-black bg-acid px-1.5 py-0.5 text-[10px] font-black uppercase leading-none text-black shadow-[2px_2px_0_#000] md:inline-block hidden">
                      Đang xem
                    </span>
                  ) : null}
                </button>
              </SwiperSlide>
            ))}
          </Swiper>
        ) : null}
      </div>

      <ProductImageViewer
        images={galleryImages}
        title={title}
        activeIndex={activeIndex}
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        onIndexChange={(index) => {
          mainSwiper?.slideTo(index);
          setActiveIndex(index);
        }}
      />
    </section>
  );
}
