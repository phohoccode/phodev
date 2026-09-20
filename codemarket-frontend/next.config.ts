import type { NextConfig } from "next";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
const parsedApiUrl = new URL(apiUrl);
const r2PublicImagesUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_IMAGES_URL;
const r2PublicImagesHost = r2PublicImagesUrl ? new URL(r2PublicImagesUrl) : null;

const nextConfig: NextConfig = {
  reactStrictMode: false,
  output: "standalone",
  // Allow CI/audit builds to use an isolated output directory when a dev
  // server owns the default `.next` directory.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    formats: ["image/webp"],
    remotePatterns: [
      {
        protocol: parsedApiUrl.protocol.replace(":", "") as "http" | "https",
        hostname: parsedApiUrl.hostname,
        port: parsedApiUrl.port,
        pathname: "/uploads/images/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "3001",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.r2.dev",
        pathname: "/**",
      },
      ...(r2PublicImagesHost
        ? [
            {
              protocol: r2PublicImagesHost.protocol.replace(":", "") as "http" | "https",
              hostname: r2PublicImagesHost.hostname,
              port: r2PublicImagesHost.port,
              pathname: "/**",
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
