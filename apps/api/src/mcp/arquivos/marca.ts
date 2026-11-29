// Marca FrotAI nos arquivos do agente (#102): as cores vêm de `packages/ui/src/theme.css`
// e a fonte é a Inter (OFL), em TTF do pacote @expo-google-fonts/inter. Nada de fonte do
// sistema: a imagem Alpine da API não tem nenhuma.
import { createRequire } from 'node:module';

export const COR = {
  primaria: '#4f46e5',
  primariaSuave: '#eef2ff',
  ciano: '#06b6d4',
  tinta: '#0f172a',
  suave: '#64748b',
  borda: '#e6e8f0',
  fundoSuave: '#f1f5f9',
  atencao: '#b45309',
  branco: '#ffffff',
} as const;

/** Paleta dos gráficos (chart-1…6): Combustível, Manutenção, Locação, Etanol, Gasolina, Diesel. */
export const PALETA = ['#06b6d4', '#f59e0b', '#4f46e5', '#10b981', '#f5c518', '#334155'] as const;

/** Cor fixa por série conhecida; as outras seguem a paleta na ordem da legenda. */
const COR_SERIE: Record<string, string> = {
  Combustível: PALETA[0],
  Manutenção: PALETA[1],
  Locação: PALETA[2],
  etanol: PALETA[3],
  gasolina: PALETA[4],
  diesel: PALETA[5],
};

export function corDaSerie(serie: string | undefined, indice: number): string {
  return (serie && COR_SERIE[serie]) || PALETA[indice % PALETA.length]!;
}

export const MARCA = 'FrotAI';
export const FONTE_DADOS = 'FrotAI, sistema de gestão da frota';

const requerer = createRequire(import.meta.url);

/** Caminhos dos TTF (resolvidos só quando um arquivo é gerado). */
export function fontes(): { regular: string; negrito: string } {
  return {
    regular: requerer.resolve('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    negrito: requerer.resolve('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  };
}
