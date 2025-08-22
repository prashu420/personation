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
  // Serve files from Google Cloud Storage using dynamic route
  async rewrites() {
    return [
      // Handle direct GCS paths (new format)
      {
        source: '/original/:path*',
        destination: '/api/file/original/:path*',
      },
      {
        source: '/revised/:path*',
        destination: '/api/file/revised/:path*',
      },
      {
        source: '/voice-notes/:path*',
        destination: '/api/file/voice-notes/:path*',
      },
      // Handle legacy paths for backward compatibility
      {
        source: '/uploads/original/:path*',
        destination: '/api/file/original/:path*',
      },
      {
        source: '/uploads/revised/:path*',
        destination: '/api/file/revised/:path*',
      },
      {
        source: '/uploads/voice-notes/:path*',
        destination: '/api/file/voice-notes/:path*',
      },
      {
        source: '/voice_notes/:path*',
        destination: '/api/file/voice-notes/:path*',
      },
    ];
  },
};

module.exports = nextConfig; 