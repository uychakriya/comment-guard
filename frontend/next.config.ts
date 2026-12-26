import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keeps the Next.js developer button away from the Page status in the side menu.
  devIndicators: { position: "top-right" },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
