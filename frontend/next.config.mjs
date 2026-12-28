/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js 14.2 bundles ESLint 9 via eslint-config-next 16.5. The legacy
  // `next lint` path passes unsupported ESLint 9 legacy options, so we lint
  // directly with the flat config (eslint.config.mjs) instead of during build.
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Reduce peak memory during static page generation on Node 24 / Windows.
  // Source maps during prerender are the usual culprit for "Generating static
  // pages" OOMs (see Next.js memory usage guide).
  productionBrowserSourceMaps: false,
  experimental: {
    serverSourceMaps: false,
    cpus: 1,
  },
};

export default nextConfig;
