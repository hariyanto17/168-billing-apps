/** @type {import('next').NextConfig} */

const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.168billiard.online',
        pathname: '/images/**',
      },
    ],
  },
}

export default nextConfig
