import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  allowedDevOrigins: ["*.replit.dev", "*.riker.replit.dev", "*.kirk.replit.dev", "*.spock.replit.dev", "*.picard.replit.dev", "*.janeway.replit.dev", "*.worf.replit.dev", "*.replit.app", "339a16e7-20df-42e4-b1f1-5df46f7eb3a7-00-sjdw90vubokc.riker.replit.dev"],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'date-fns', 'framer-motion'],
    staleTimes: {
      dynamic: 300,
      static: 600,
    },
  },
  headers: async () => [
    {
      source: '/_next/static/:path*',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
      ],
    },
    {
      source: '/api/:path*',
      headers: [
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
      ],
    },
  ],
  serverExternalPackages: ['pino'],
};

export default nextConfig;
