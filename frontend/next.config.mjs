/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js 14.2 bundles ESLint 9 via eslint-config-next 16.5. The legacy
  // `next lint` path passes unsupported ESLint 9 legacy options, so we lint
  // directly with the flat config via scripts/run-lint.sh instead.
};

export default nextConfig;
