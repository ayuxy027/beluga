import type { NextConfig } from 'next'

const api = process.env.BELUGA_API ?? 'http://127.0.0.1:8787'

const nextConfig: NextConfig = {
  devIndicators: false,
  agentRules: false,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]
  },
}

export default nextConfig
