import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
