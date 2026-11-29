// Dados SIMULADOS da frota (simulado = true), coerentes com o seed de packages/db/src/seed.ts:
// mesmas 20 filiais e quantidades, mesmo mix de contratos (58 Localiza, 26 Transamérica,
// 46 próprios), mesmos departamentos e modelos. Determinístico (PRNG com semente fixa).
// O veículo da demo (QBX4F21, Sinop) e os bloqueados do painel são fixos.
import type { Condutor, Contrato, Departamento, Filial, Veiculo } from '@frota/domain';

export const SEMENTE = 20_260_401;
/** Data de referência da demo (igual à do seed): "agora" nas telas mock. */
export const AGORA = new Date('2026-11-28T14:05:00-04:00');

function prng(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r = prng(SEMENTE);
const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
const hex = (n: number) => Array.from({ length: n }, () => int(0, 15).toString(16)).join('');
/** UUID v4 válido para o z.uuid() do domínio. */
const uuid = () =>
  `${hex(8)}-${hex(4)}-4${hex(3)}-${pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`;

const FILIAIS_SEED: [string, number][] = [
  ['Sinop', 14],
  ['Sorriso', 12],
  ['Lucas do Rio Verde', 11],
  ['Nova Mutum', 9],
  ['Tapurah', 6],
  ['Alta Floresta', 7],
  ['Matupá', 5],
  ['Porto dos Gaúchos', 4],
  ['Cuiabá', 10],
  ['Rondonópolis', 8],
  ['Primavera do Leste', 7],
  ['Campo Verde', 5],
  ['Tangará da Serra', 5],
  ['Campo Novo do Parecis', 5],
  ['Diamantino', 4],
  ['Sapezal', 4],
  ['Querência', 4],
  ['Juína', 4],
  ['Canarana', 3],
  ['Colíder', 3],
];

export const filiais: Filial[] = FILIAIS_SEED.map(([cidade]) => ({
  id: uuid(),
  nome: `Amazônia Máquinas ${cidade}`,
  cidade,
  uf: 'MT',
}));

const DEPTOS = [
  { codigo: 'servicos', nome: 'Serviços', peso: 60 },
  { codigo: 'comercial', nome: 'Comercial', peso: 15 },
  { codigo: 'pecas', nome: 'Peças', peso: 15 },
  { codigo: 'administrativo', nome: 'Administrativo', peso: 10 },
] as const;

export const departamentos: Departamento[] = DEPTOS.map(({ codigo, nome }) => ({
  id: uuid(),
  codigo,
  nome,
  ativo: true,
}));

const MODELOS: Record<(typeof DEPTOS)[number]['codigo'], [string, string][]> = {
  servicos: [
    ['Toyota', 'Hilux'],
    ['Chevrolet', 'S10'],
    ['Ford', 'Ranger'],
    ['Mitsubishi', 'L200 Triton'],
    ['Volkswagen', 'Amarok'],
    ['Fiat', 'Toro'],
  ],
  comercial: [
    ['Fiat', 'Toro'],
    ['Volkswagen', 'T-Cross'],
    ['Jeep', 'Compass'],
    ['Fiat', 'Strada'],
  ],
  pecas: [
    ['Fiat', 'Strada'],
    ['Volkswagen', 'Saveiro'],
    ['Fiat', 'Fiorino'],
    ['Renault', 'Oroch'],
  ],
  administrativo: [
    ['Fiat', 'Mobi'],
    ['Renault', 'Kwid'],
    ['Chevrolet', 'Onix'],
    ['Hyundai', 'HB20'],
  ],
};

const NOMES = [
  'Ana',
  'Bruno',
  'Carla',
  'Diego',
  'Eduarda',
  'Felipe',
  'Gabriela',
  'Henrique',
  'Isabela',
  'Juliano',
  'Larissa',
  'Mateus',
  'Natália',
  'Otávio',
  'Paula',
  'Rodrigo',
  'Simone',
  'Tiago',
  'Vanessa',
  'Wagner',
];
const SOBRENOMES = [
  'Almeida',
  'Barbosa',
  'Cardoso',
  'Dias',
  'Ferreira',
  'Gomes',
  'Lima',
  'Martins',
  'Nogueira',
  'Oliveira',
  'Pereira',
  'Ribeiro',
  'Santos',
  'Souza',
  'Teixeira',
  'Vieira',
];

function cpf(): string {
  let base: number[];
  do base = Array.from({ length: 9 }, () => int(0, 9));
  while (base.every((d) => d === base[0]));
  const dv = (ds: number[]) => {
    const soma = ds.reduce((acc, d, i) => acc + d * (ds.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = dv(base);
  return [...base, d1, dv([...base, d1])].join('');
}

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const placasUsadas = new Set<string>(['QBX4F21', 'RAA8B13', 'RAC2J09', 'QCT7H44']);
function placa(): string {
  let p: string;
  do
    p = `${pick([...LETRAS])}${pick([...LETRAS])}${pick([...LETRAS])}${int(0, 9)}${pick([...LETRAS])}${int(10, 99)}`;
  while (placasUsadas.has(p));
  placasUsadas.add(p);
  return p;
}

const MIX = [
  ...Array<Contrato['tipo']>(58).fill('localiza'),
  ...Array<Contrato['tipo']>(26).fill('transamerica'),
  ...Array<Contrato['tipo']>(46).fill('proprio'),
];
for (let i = MIX.length - 1; i > 0; i--) {
  const j = Math.floor(r() * (i + 1));
  [MIX[i], MIX[j]] = [MIX[j]!, MIX[i]!];
}

/** Veículos fixos da narrativa da demo (placa → dados). */
const FIXOS: Record<string, Partial<Veiculo> & { cidade: string; contrato: Contrato['tipo'] }> = {
  QBX4F21: {
    marca: 'Toyota',
    modelo: 'Hilux',
    ano: 2024,
    kmAtual: 84_318,
    situacao: 'bloqueado',
    cidade: 'Sinop',
    contrato: 'localiza',
  },
  RAC2J09: {
    marca: 'Chevrolet',
    modelo: 'S10',
    ano: 2023,
    kmAtual: 61_204,
    situacao: 'bloqueado',
    cidade: 'Lucas do Rio Verde',
    contrato: 'localiza',
  },
  QCT7H44: {
    marca: 'Fiat',
    modelo: 'Strada',
    ano: 2022,
    kmAtual: 97_540,
    situacao: 'bloqueado',
    cidade: 'Cuiabá',
    contrato: 'proprio',
  },
  RAA8B13: {
    marca: 'Fiat',
    modelo: 'Strada',
    ano: 2024,
    kmAtual: 38_112,
    situacao: 'ativo',
    cidade: 'Sorriso',
    contrato: 'transamerica',
  },
};

export const condutores: Condutor[] = [];
export const veiculos: Veiculo[] = [];
export const contratos: Contrato[] = [];

/** Condutor da demo (João Pereira, Sinop) com CNH terminando em 4821. */
export const JOAO_ID = uuid();

const REF = AGORA.getTime();
const MES = 30 * 24 * 3_600_000;
const fixosRestantes = Object.entries(FIXOS);

FILIAIS_SEED.forEach(([cidade, quantidade], fi) => {
  const filial = filiais[fi]!;
  for (let i = 0; i < quantidade; i++) {
    const fixoIdx = fixosRestantes.findIndex(([, f]) => f.cidade === cidade);
    const fixo = fixoIdx >= 0 ? fixosRestantes.splice(fixoIdx, 1)[0] : undefined;
    let tipo = MIX[veiculos.length]!;
    if (fixo) {
      // troca no mix para manter a soma exata de cada contrato
      const j = MIX.findIndex((t, k) => k > veiculos.length && t === fixo[1].contrato);
      if (j > 0 && tipo !== fixo[1].contrato)
        [MIX[j], MIX[veiculos.length]] = [tipo, fixo[1].contrato];
      tipo = fixo[1].contrato;
    }
    const locado = tipo !== 'proprio';
    const pesoTotal = DEPTOS.reduce((s, d) => s + d.peso, 0);
    let alvo = r() * pesoTotal;
    const dep = fixo ? DEPTOS[0] : (DEPTOS.find((d) => (alvo -= d.peso) < 0) ?? DEPTOS[0]);
    const [marca, modelo] = pick(MODELOS[dep.codigo]);

    let condutorId: string | null = null;
    if (fixo || r() < 0.92) {
      condutorId = fixo?.[0] === 'QBX4F21' ? JOAO_ID : uuid();
      const nome = fixo?.[0] === 'QBX4F21' ? 'João Pereira' : `${pick(NOMES)} ${pick(SOBRENOMES)}`;
      condutores.push({
        id: condutorId,
        nome,
        cpf: cpf(),
        cnh:
          fixo?.[0] === 'QBX4F21'
            ? '73019264821'
            : `${int(10_000, 99_999)}${int(100_000, 999_999)}`,
        cnhValidade: new Date(REF + int(-2, 60) * MES),
        filialId: filial.id,
        ativo: true,
      });
    }

    const id = uuid();
    veiculos.push({
      id,
      placa: fixo?.[0] ?? placa(),
      marca: fixo?.[1].marca ?? marca,
      modelo: fixo?.[1].modelo ?? modelo,
      ano: fixo?.[1].ano ?? (locado ? int(2022, 2026) : int(2016, 2025)),
      filialId: filial.id,
      departamentoId: departamentos.find((d) => d.codigo === dep.codigo)!.id,
      condutorId,
      situacao: fixo?.[1].situacao ?? (r() < 0.9 ? 'ativo' : r() < 0.7 ? 'manutencao' : 'inativo'),
      kmAtual: fixo?.[1].kmAtual ?? (locado ? int(5_000, 90_000) : int(40_000, 250_000)),
    });

    const inicio = new Date(REF - int(1, locado ? 30 : 96) * MES);
    contratos.push({
      id: uuid(),
      veiculoId: id,
      tipo,
      inicio,
      fim:
        fixo?.[0] === 'QBX4F21'
          ? new Date('2027-03-31T00:00:00-04:00')
          : locado
            ? new Date(inicio.getTime() + pick([24, 36]) * MES)
            : null,
      valorMensal: locado ? Math.round(int(300_000, 750_000)) / 100 : null,
      franquiaKmMensal: locado ? pick([2_500, 3_000, 4_000, 5_000]) : null,
      franquiaPneus: tipo === 'localiza' ? (fixo ? 4 : pick([4, 8])) : null,
    });
  }
});
