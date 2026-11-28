import type { MetadataRoute } from 'next';

// PWA dos condutores. TODO(F03): ícones e service worker offline-first (R8).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Frota · Campo',
    short_name: 'Frota',
    start_url: '/campo',
    display: 'standalone',
    lang: 'pt-BR',
    background_color: '#F5F5F8',
    theme_color: '#2B2173',
  };
}
