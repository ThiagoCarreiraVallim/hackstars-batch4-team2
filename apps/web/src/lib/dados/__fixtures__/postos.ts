// Postos SIMULADOS da rede (mesmos nomes e CNPJs fictícios do seed de packages/db,
// seed-prime.ts). CNPJ com dígito válido na série 99; preço por produto como na tabela
// "Preços da Rede" do Prime.
import { completarCnpj, type ProdutoPosto } from '@frota/domain';
import { AGORA } from './frota';

export interface PostoRede {
  id: string;
  cnpj: string;
  nome: string;
  cidade: string;
  horario: string;
  precos: Partial<Record<ProdutoPosto, number>>;
  atualizadoEm: Date;
  simulado: true;
}

const BASE: [nome: string, cidade: string][] = [
  ['Posto Trevo', 'Sinop'],
  ['Auto Posto Sinop Norte', 'Sinop'],
  ['Posto Ipiranga BR-163', 'Sorriso'],
  ['Posto Sorriso Centro', 'Sorriso'],
  ['Auto Posto Rio Verde', 'Lucas do Rio Verde'],
  ['Posto Mutum', 'Nova Mutum'],
  ['Posto Floresta', 'Alta Floresta'],
  ['Posto Cuiabá Sul', 'Cuiabá'],
];

export const POSTOS_REDE: PostoRede[] = BASE.map(([nome, cidade], i) => ({
  id: `c9b00000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  cnpj: completarCnpj(`99${String(800_000 + i).padStart(6, '0')}0001`),
  nome,
  cidade,
  horario: i % 2 ? '06:00 às 22:00' : '24 horas',
  precos: {
    gasolina: Math.round((6.39 + (i % 4) * 0.04) * 1000) / 1000,
    etanol: Math.round((4.59 + (i % 4) * 0.04) * 1000) / 1000,
    ...(i % 3 !== 2 && { diesel_s10: Math.round((6.19 + (i % 4) * 0.04) * 1000) / 1000 }),
  },
  atualizadoEm: new Date(AGORA.getTime() - (i + 1) * 3_600_000),
  simulado: true,
}));
