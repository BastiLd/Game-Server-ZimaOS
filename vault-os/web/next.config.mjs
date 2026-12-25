// Keep the build offline: no anonymous usage reports to the framework vendor.
process.env.NEXT_TELEMETRY_DISABLED = '1';

// Static export so the prototype can be served by any file server (for
// example under /vault inside the CraftControl panel). VAULT_BASE_PATH is
// empty for local development and "/vault" in the panel image.
const basePath = process.env.VAULT_BASE_PATH ?? '';

// (Opus 5.6) `npm run build:plugin` makes the interface that the VaultLog plugin serves for a real
// server (src/config/live.ts). It has its own folder, so it never ends up in the panel image.
const live = process.env.NEXT_PUBLIC_VAULT_LIVE === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  ...(live ? { distDir: 'out-plugin' } : null),
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  devIndicators: false,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
