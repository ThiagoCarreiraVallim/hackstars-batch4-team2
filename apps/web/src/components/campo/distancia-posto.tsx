'use client';
// Distância até o posto calculada no aparelho. O servidor não sabe onde o condutor está e a
// posição não vai a lugar nenhum (LGPD, R6): pede a localização uma vez por carga da página
// e divide o resultado entre todos os postos da lista.
import { useEffect, useState } from 'react';
import { textoDistancia, type Coordenada } from '@/lib/campo/postos';

type Geo = Pick<Geolocation, 'getCurrentPosition'>;

/** Pede a posição ao navegador; null sem suporte, sem permissão ou em erro. */
export function pedirPosicao(geo: Geo | undefined): Promise<Coordenada | null> {
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      geo.getCurrentPosition(
        (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 10_000 },
      );
    } catch {
      resolve(null);
    }
  });
}

let posicao: Promise<Coordenada | null> | null = null;

/** Uma única pergunta ao navegador para todos os postos da página. */
export function posicaoUmaVez(geo: Geo | undefined): Promise<Coordenada | null> {
  posicao ??= pedirPosicao(geo);
  return posicao;
}

/** Só para testes: esquece a posição guardada. */
export function esquecerPosicao(): void {
  posicao = null;
}

export function DistanciaPosto({
  latitude,
  longitude,
}: {
  latitude: number | null;
  longitude: number | null;
}) {
  const [origem, setOrigem] = useState<Coordenada | null>(null);
  const temCoordenada = latitude !== null && longitude !== null;

  useEffect(() => {
    if (!temCoordenada) return;
    let ativo = true;
    void posicaoUmaVez(typeof navigator === 'undefined' ? undefined : navigator.geolocation).then(
      (p) => {
        if (ativo) setOrigem(p);
      },
    );
    return () => {
      ativo = false;
    };
  }, [temCoordenada]);

  const texto = textoDistancia(origem, { latitude, longitude });
  if (!texto) return null;
  return <span className="tabular-nums">{texto}</span>;
}
