import type { MetadataRoute } from 'next';

// PWA dos condutores. TODO(F03): ícones e service worker offline-first (R8).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FrotAI · Campo',
    short_name: 'FrotAI',
    start_url: '/campo',
    display: 'standalone',
    lang: 'pt-BR',
    background_color: '#F6F7FB',
    theme_color: '#0B1020',
  };
}
