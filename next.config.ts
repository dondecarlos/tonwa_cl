import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Permite HMR/websocket desde la IP LAN de desarrollo (Next 16 bloquea orígenes cruzados por defecto).
  allowedDevOrigins: ["192.168.1.83"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
