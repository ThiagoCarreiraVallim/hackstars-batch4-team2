import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // pacotes internos exportam TypeScript direto (sem build próprio)
  transpilePackages: ['@frota/ui', '@frota/auth', '@frota/domain'],
  poweredByHeader: false,
};

export default nextConfig;
