// Keep the build offline: no anonymous usage reports to the framework vendor.
process.env.NEXT_TELEMETRY_DISABLED = '1';

// Static export so the prototype can be served by any file server (for
// example under /vault inside the CraftControl panel). VAULT_BASE_PATH is
// empty for local development and "/vault" in the panel image.
const basePath = process.env.VAULT_BASE_PATH ?? '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  devIndicators: false,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
