import type { NextConfig } from 'next'

const api = process.env.BELUGA_API ?? 'http://127.0.0.1:8787'

const nextConfig: NextConfig = {
  devIndicators: false,
  agentRules: false,
  // A bench that must play new negotiations can take ~20 s; the default 30 s proxy limit is too close.
  experimental: { proxyTimeout: 180_000 },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]
  },
}

export default nextConfig
