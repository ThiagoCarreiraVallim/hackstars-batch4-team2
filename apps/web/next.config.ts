import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // pacotes internos exportam TypeScript direto (sem build próprio)
  transpilePackages: ['@frota/ui', '@frota/auth', '@frota/domain'],
  poweredByHeader: false,
  experimental: {
    // chamado do /campo envia foto (até 8 MB) e áudio (até 1 min) pela Server Action
    serverActions: { bodySizeLimit: '10mb' },
  },
};

export default nextConfig;
