/** @type {import('next').NextConfig} */
const API_URL = (process.env.API_URL || 'http://localhost:3030/api').replace(/\/+$/, '');

const nextConfig = {
  async rewrites() {
    return [
      { source: '/backend/:path*', destination: `${API_URL}/:path*` },
    ];
  },
};

export default nextConfig;
