import path from 'node:path';
import type { NextConfig } from 'next';

// Imagem Docker (apps/web/Dockerfile): servidor enxuto em .next/standalone, com os arquivos
// rastreados a partir da raiz do monorepo. Fora do Docker, `next start` segue igual.
const standalone =
  process.env.NEXT_OUTPUT_STANDALONE === '1'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.join(process.cwd(), '../..') }
    : {};

const nextConfig: NextConfig = {
  // pacotes internos exportam TypeScript direto (sem build próprio)
  transpilePackages: ['@frota/ui', '@frota/auth', '@frota/domain'],
  poweredByHeader: false,
  ...standalone,
  experimental: {
    // chamado do /campo envia foto (até 8 MB) e áudio (até 1 min) pela Server Action
    serverActions: { bodySizeLimit: '10mb' },
  },
};

export default nextConfig;
