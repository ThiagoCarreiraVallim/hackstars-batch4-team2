// Fixture SINTÉTICA no formato exato da C3 (GET /indicadores/gastos e /indicadores/bloqueios,
// snake_case): 3 empresas, 6 filiais, 4 departamentos, 3 categorias, 3 combustíveis, 2 frotas,
// 5 regras e 10 veículos com placas e condutores inventados. Usada só com sessão simulada
// quando a C3 não responde (dev/teste). Nada aqui é dado real.
import { ROTULOS_BLOQUEIO_PRIME } from '@frota/domain';
import { mesesEntre } from '../../painel/periodo';

type Linha = Record<string, string | number | null>;

const EMPRESAS = [
  { id: 'e0000000-0000-4000-8000-000000000001', nome: 'Alfa Máquinas' },
  { id: 'e0000000-0000-4000-8000-000000000002', nome: 'Beta Tratores' },
  { id: 'e0000000-0000-4000-8000-000000000003', nome: 'Gama Agro' },
] as const;

const FILIAIS = [
  { id: 'f0000000-0000-4000-8000-000000000001', cidade: 'Cuiabá', empresa: 0 },
  { id: 'f0000000-0000-4000-8000-000000000002', cidade: 'Rondonópolis', empresa: 0 },
  { id: 'f0000000-0000-4000-8000-000000000003', cidade: 'Sinop', empresa: 1 },
  { id: 'f0000000-0000-4000-8000-000000000004', cidade: 'Goiânia', empresa: 1 },
  { id: 'f0000000-0000-4000-8000-000000000005', cidade: 'Palmas', empresa: 2 },
  { id: 'f0000000-0000-4000-8000-000000000006', cidade: 'Porto Velho', empresa: 2 },
] as const;

const DEPARTAMENTOS = [
  { id: 'd0000000-0000-4000-8000-000000000001', nome: 'Serviços' },
  { id: 'd0000000-0000-4000-8000-000000000002', nome: 'Peças' },
  { id: 'd0000000-0000-4000-8000-000000000003', nome: 'Comercial' },
  { id: 'd0000000-0000-4000-8000-000000000004', nome: 'Administrativo' },
] as const;

const COMBUSTIVEIS = [
  { id: 'gasolina', preco: 6.19 },
  { id: 'etanol', preco: 4.29 },
  { id: 'diesel', preco: 5.99 },
] as const;

const REGRAS = Object.entries(ROTULOS_BLOQUEIO_PRIME) as [string, string][];

const VEICULOS = Array.from({ length: 10 }, (_, i) => ({
  id: `a0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  placa: `SIM1A${String(i + 1).padStart(2, '0')}`,
  filial: i % FILIAIS.length,
  departamento: i % DEPARTAMENTOS.length,
  condutorId: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  condutor: `Condutor Simulado ${String(i + 1).padStart(2, '0')}`,
}));

/** Número estável em [0, 1) a partir de um texto (sem Math.random). */
function sorteio(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

const arred = (v: number, casas = 2) => Math.round(v * 10 ** casas) / 10 ** casas;

function local(filial: number, departamento: number): Linha {
  const f = FILIAIS[filial]!;
  const e = EMPRESAS[f.empresa]!;
  const d = DEPARTAMENTOS[departamento]!;
  return {
    empresa: e.nome,
    empresa_id: e.id,
    cidade: f.cidade,
    filial: f.cidade,
    filial_id: f.id,
    departamento: d.nome,
    departamento_id: d.id,
  };
}

function gastosGrao(meses: string[]): Linha[] {
  const linhas: Linha[] = [];
  for (const mes of meses) {
    FILIAIS.forEach((_, fi) => {
      DEPARTAMENTOS.forEach((_, di) => {
        for (const frota of ['propria', 'locada'] as const) {
          const base = { mes, ...local(fi, di), frota };
          for (const c of COMBUSTIVEIS) {
            const litros = arred(150 + sorteio(`${mes}${fi}${di}${frota}${c.id}`) * 650, 3);
            linhas.push({
              ...base,
              categoria: 'combustivel',
              combustivel: c.id,
              valor: arred(litros * c.preco),
              litros,
            });
          }
          linhas.push({
            ...base,
            categoria: 'manutencao',
            combustivel: null,
            valor: arred(600 + sorteio(`${mes}${fi}${di}${frota}m`) * 2400),
            litros: null,
          });
          if (frota === 'locada') {
            linhas.push({
              ...base,
              categoria: 'locacao',
              combustivel: null,
              valor: arred(2500 + sorteio(`${mes}${fi}${di}l`) * 2500),
              litros: null,
            });
          }
        }
      });
    });
  }
  return linhas;
}

function bloqueiosGrao(meses: string[]): Linha[] {
  const linhas: Linha[] = [];
  for (const mes of meses) {
    for (const v of VEICULOS) {
      for (const [regra, rotulo] of REGRAS) {
        const quantidade = Math.floor(sorteio(`${mes}${v.placa}${regra}`) * 4) - 1;
        if (quantidade <= 0) continue;
        linhas.push({
          mes,
          ...local(v.filial, v.departamento),
          regra,
          regra_rotulo: rotulo,
          veiculo: v.placa,
          veiculo_id: v.id,
          condutor: v.condutor,
          condutor_id: v.condutorId,
          quantidade,
        });
      }
    }
  }
  return linhas;
}

/** Campos que acompanham cada dimensão na resposta da C3. */
const CAMPOS: Record<string, string[]> = {
  mes: ['mes'],
  empresa: ['empresa', 'empresa_id'],
  cidade: ['cidade'],
  filial: ['filial', 'filial_id'],
  departamento: ['departamento', 'departamento_id'],
  categoria: ['categoria'],
  combustivel: ['combustivel'],
  frota: ['frota'],
  regra: ['regra', 'regra_rotulo'],
  veiculo: ['veiculo', 'veiculo_id'],
  condutor: ['condutor', 'condutor_id'],
};

export interface ConsultaFixture {
  de: string;
  ate: string;
  empresa?: string;
  cidade?: string;
  filialId?: string;
  departamento?: string;
}

function filtrar(linhas: Linha[], q: ConsultaFixture): Linha[] {
  return linhas.filter(
    (l) =>
      (!q.empresa || l.empresa_id === q.empresa) &&
      (!q.cidade || l.cidade === q.cidade) &&
      (!q.filialId || l.filial_id === q.filialId) &&
      (!q.departamento || l.departamento_id === q.departamento),
  );
}

function agrupar(linhas: Linha[], dims: string[], medidas: string[]): Linha[] {
  const campos = dims.flatMap((d) => CAMPOS[d] ?? []);
  const grupos = new Map<string, Linha>();
  for (const l of linhas) {
    const chave = JSON.stringify(campos.map((c) => l[c] ?? null));
    let g = grupos.get(chave);
    if (!g) {
      const novo: Linha = Object.fromEntries([
        ...campos.map((c) => [c, l[c] ?? null]),
        ...medidas.map((m) => [m, null]),
      ]);
      grupos.set(chave, novo);
      g = novo;
    }
    for (const m of medidas) {
      const v = l[m];
      if (typeof v === 'number') g[m] = arred(Number(g[m] ?? 0) + v, 3);
    }
  }
  return [...grupos.values()];
}

/** Resposta de GET /indicadores/gastos (snake_case), agregada por `agrupar`. */
export function respostaGastosFixture(q: ConsultaFixture, dims: string[]) {
  const linhas = agrupar(filtrar(gastosGrao(mesesEntre(q.de, q.ate)), q), dims, [
    'valor',
    'litros',
  ]).map((l) => ({ ...l, valor: arred(Number(l.valor ?? 0)) }));
  return {
    linhas,
    origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
  };
}

/** Resposta de GET /indicadores/bloqueios (snake_case), agregada por `agrupar`. */
export function respostaBloqueiosFixture(q: ConsultaFixture, dims: string[]) {
  return {
    linhas: agrupar(filtrar(bloqueiosGrao(mesesEntre(q.de, q.ate)), q), dims, ['quantidade']),
  };
}

export const FIXTURE_C3 = { EMPRESAS, FILIAIS, DEPARTAMENTOS, VEICULOS } as const;
