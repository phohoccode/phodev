"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Navigation, Thumbs } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import { useState } from "react";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/thumbs";
import { mediaUrl } from "@/lib/constants";
import type { ProductImage } from "@/types/product";

type ProductImageGalleryProps = {
  images?: ProductImage[];
  title: string;
};

export function ProductImageGallery({ images = [], title }: ProductImageGalleryProps) {
  const [thumbsSwiper, setThumbsSwiper] = useState<SwiperInstance | null>(null);
  const galleryImages =
    images.length > 0
      ? images
      : [{ id: "placeholder", url: "/placeholder-product.png", alt: title, sortOrder: 0 }];

  return (
    <section>
      <h2 className="mb-3 text-lg font-black uppercase text-black sm:text-xl">
        Ảnh demo sản phẩm
      </h2>
      <div className="relative border-2 border-black bg-paper p-3 shadow-brutal-sm">
        <button className="gallery-prev absolute left-5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid">
          <ChevronLeft className="h-5 w-5" />
          <span className="sr-only">Ảnh trước</span>
        </button>
        <button className="gallery-next absolute right-5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid">
          <ChevronRight className="h-5 w-5" />
          <span className="sr-only">Ảnh sau</span>
        </button>

        <Swiper
          modules={[Navigation, Thumbs]}
          navigation={{ prevEl: ".gallery-prev", nextEl: ".gallery-next" }}
          thumbs={{ swiper: thumbsSwiper }}
          className="overflow-hidden border-2 border-black bg-white"
        >
          {galleryImages.map((image) => (
            <SwiperSlide key={image.id}>
              <div className="relative aspect-[16/10] w-full bg-white">
                <Image
                  src={mediaUrl(image.url)}
                  alt={image.alt || title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  className="object-contain"
                />
              </div>
            </SwiperSlide>
          ))}
        </Swiper>

        {galleryImages.length > 1 ? (
          <Swiper
            modules={[Thumbs]}
            watchSlidesProgress
            slidesPerView={4}
            spaceBetween={8}
            onSwiper={setThumbsSwiper}
            className="mt-3"
          >
            {galleryImages.map((image) => (
              <SwiperSlide key={`${image.id}-thumb`}>
                <div className="relative aspect-video cursor-pointer overflow-hidden border-2 border-black bg-white">
                  <Image
                    src={mediaUrl(image.url)}
                    alt={image.alt || title}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        ) : null}
      </div>
    </section>
  );
}
