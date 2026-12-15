/** @type {import('next').NextConfig} */
const API_URL = process.env.API_URL || 'http://localhost:3030/api';

const nextConfig = {
  // O navegador chama /backend/... e o Next repassa para a API.
  // Assim você não precisa configurar CORS no Express.
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${API_URL}/:path*` }];
  },
  reactCompiler: true,
};

export default nextConfig;
