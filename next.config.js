/** @type {import('next').NextConfig} */
const nextConfig = {
  // Use static export so Tauri can bundle from the out/ directory
  output: 'export',
  images: {
    unoptimized: true,
  },
  // Use default .next directory for development
  // distDir: 'out',  // Only for production
  reactStrictMode: true,
  swcMinify: true,
}

module.exports = nextConfig

