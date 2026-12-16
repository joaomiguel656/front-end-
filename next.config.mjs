/** @type {import('next').NextConfig} */
const API_URL = process.env.API_URL || 'http://localhost:3030/api';

const nextConfig = {
  async rewrites() {
    return [
      { source: '/backend/:path*', destination: 'http://localhost:3030/api/:path*' },
    ];
  },
};

export default nextConfig;
