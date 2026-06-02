"use client";

import NextTopLoader from "nextjs-toploader";

export function TopLoaderProvider() {
  return (
    <NextTopLoader
      color="#FFD84D"
      height={5}
      showSpinner={false}
      crawl
      crawlSpeed={200}
      easing="ease"
      speed={200}
      shadow="0 0 0 transparent"
    />
  );
}
