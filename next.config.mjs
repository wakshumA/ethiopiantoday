/** @type {import('next').NextConfig} */
const nextConfig = {
  // Native binaries must be loaded from node_modules rather than bundled.
  serverExternalPackages: ['ffmpeg-static', 'puppeteer'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' }
    ]
  }
}

export default nextConfig
