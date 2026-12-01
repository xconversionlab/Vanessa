import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "5mb", // supports pasted QUO transcripts + future file uploads
    },
  },
  images: {
    remotePatterns: [],
  },
};

export default nextConfig;
