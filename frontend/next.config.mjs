/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // Local dev on a low-memory Windows machine.
  // Build uses NODE_OPTIONS from the environment; dev uses this fallback.
  webpack: (config) => {
    config.cache = false
    return config
  },
}

export default nextConfig
