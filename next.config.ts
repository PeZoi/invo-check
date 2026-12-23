import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  webpack: (config) => {
    // Tránh cảnh báo module native 'canvas' từ pdfjs-dist trong bundle trình duyệt
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
