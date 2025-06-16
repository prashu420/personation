/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
    unoptimized: process.env.NODE_ENV === 'production',
  },
  // Enable static file serving for uploads and voice notes
  experimental: {
    largePageDataBytes: 128 * 1000 * 1000, // 128MB
    urlImports: ['https://**'],
  },
  // Ensure uploads and voice notes are properly served
  async rewrites() {
    return [
      {
        source: '/uploads/:path*',
        destination: '/api/serve-file?filePath=/uploads/:path*',
      },
      {
        source: '/voice_notes/:path*',
        destination: '/api/serve-file?filePath=/voice_notes/:path*',
      },
    ];
  },
};

module.exports = nextConfig; 