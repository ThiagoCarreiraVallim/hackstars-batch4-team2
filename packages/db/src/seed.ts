// Dados SIMULADOS (simulado = true) para demo e desenvolvimento: 20 filiais em MT,
// 130 veículos (próprios + Localiza + Transamérica), condutores e contratos.
// Determinístico: mesma semente → mesmos dados (IDs inclusive), então o seed é idempotente.
import { fakerPT_BR } from '@faker-js/faker';
import type { condutores, contratos, departamentos, filiais, veiculos } from './schema';

export const SEMENTE_PADRAO = 20_260_401;
/** Data de referência fixa para o seed não depender do relógio. */
export const DATA_REFERENCIA = new Date('2026-11-01T12:00:00-04:00');

/** Filiais: as 8 primeiras são cidades reais da Amazônia Máquinas; o resto completa 20 em MT. */
export const FILIAIS_SEED: { cidade: string; veiculos: number }[] = [
  { cidade: 'Sinop', veiculos: 14 },
  { cidade: 'Sorriso', veiculos: 12 },
  { cidade: 'Lucas do Rio Verde', veiculos: 11 },
  { cidade: 'Nova Mutum', veiculos: 9 },
  { cidade: 'Tapurah', veiculos: 6 },
  { cidade: 'Alta Floresta', veiculos: 7 },
  { cidade: 'Matupá', veiculos: 5 },
  { cidade: 'Porto dos Gaúchos', veiculos: 4 },
  { cidade: 'Cuiabá', veiculos: 10 },
  { cidade: 'Rondonópolis', veiculos: 8 },
  { cidade: 'Primavera do Leste', veiculos: 7 },
  { cidade: 'Campo Verde', veiculos: 5 },
  { cidade: 'Tangará da Serra', veiculos: 5 },
  { cidade: 'Campo Novo do Parecis', veiculos: 5 },
  { cidade: 'Diamantino', veiculos: 4 },
  { cidade: 'Sapezal', veiculos: 4 },
  { cidade: 'Querência', veiculos: 4 },
  { cidade: 'Juína', veiculos: 4 },
  { cidade: 'Canarana', veiculos: 3 },
  { cidade: 'Colíder', veiculos: 3 },
];

/** Mix de contratos (soma 130): ~45 % Localiza, ~20 % Transamérica, ~35 % próprios. */
export const MIX_CONTRATOS = { localiza: 58, transamerica: 26, proprio: 46 } as const;

const DEPARTAMENTOS_SEED = [
  { codigo: 'servicos', nome: 'Serviços', peso: 60 },
  { codigo: 'comercial', nome: 'Comercial', peso: 15 },
  { codigo: 'pecas', nome: 'Peças', peso: 15 },
  { codigo: 'administrativo', nome: 'Administrativo', peso: 10 },
] as const;

const MODELOS: Record<(typeof DEPARTAMENTOS_SEED)[number]['codigo'], [string, string][]> = {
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

type Faker = typeof fakerPT_BR;

/** CPF com dígitos verificadores válidos (apenas para dados simulados). */
export function gerarCpf(faker: Faker): string {
  let base: number[];
  do {
    base = Array.from({ length: 9 }, () => faker.number.int({ min: 0, max: 9 }));
  } while (base.every((d) => d === base[0]));
  const digito = (digits: number[]) => {
    const soma = digits.reduce((acc, d, i) => acc + d * (digits.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = digito(base);
  const d2 = digito([...base, d1]);
  return [...base, d1, d2].join('');
}

function gerarPlaca(faker: Faker, usadas: Set<string>): string {
  let placa: string;
  do {
    placa =
      faker.string.alpha({ length: 3, casing: 'upper' }) +
      faker.string.numeric(1) +
      faker.string.alpha({ length: 1, casing: 'upper' }) +
      faker.string.numeric(2);
  } while (usadas.has(placa));
  usadas.add(placa);
  return placa;
}

const MES_MS = 30 * 24 * 60 * 60 * 1000;
const deslocarMeses = (data: Date, meses: number) => new Date(data.getTime() + meses * MES_MS);

export interface DadosSeed {
  filiais: (typeof filiais.$inferInsert)[];
  departamentos: (typeof departamentos.$inferInsert)[];
  condutores: (typeof condutores.$inferInsert)[];
  veiculos: (typeof veiculos.$inferInsert)[];
  contratos: (typeof contratos.$inferInsert)[];
}

export function gerarSeed(semente = SEMENTE_PADRAO): DadosSeed {
  const faker = fakerPT_BR;
  faker.seed(semente);
  const ref = DATA_REFERENCIA;

  const departamentosRows = DEPARTAMENTOS_SEED.map(({ codigo, nome }) => ({
    id: faker.string.uuid(),
    codigo,
    nome,
  }));

  const filiaisRows = FILIAIS_SEED.map(({ cidade }) => ({
    id: faker.string.uuid(),
    nome: `Amazônia Máquinas ${cidade}`,
    cidade,
    uf: 'MT',
    simulado: true,
  }));

  const tipos = faker.helpers.shuffle(
    Object.entries(MIX_CONTRATOS).flatMap(([tipo, n]) =>
      Array.from({ length: n }, () => tipo as keyof typeof MIX_CONTRATOS),
    ),
  );

  const placas = new Set<string>();
  const cpfs = new Set<string>();
  const dados: DadosSeed = {
    filiais: filiaisRows,
    departamentos: departamentosRows,
    condutores: [],
    veiculos: [],
    contratos: [],
  };

  FILIAIS_SEED.forEach(({ veiculos: quantidade }, filialIndex) => {
    const filial = filiaisRows[filialIndex]!;
    for (let i = 0; i < quantidade; i++) {
      const tipo = tipos[dados.veiculos.length]!;
      const locado = tipo !== 'proprio';
      const dep = faker.helpers.weightedArrayElement(
        DEPARTAMENTOS_SEED.map((d) => ({ weight: d.peso, value: d })),
      );
      const [marca, modelo] = faker.helpers.arrayElement(MODELOS[dep.codigo]);

      let condutorId: string | null = null;
      if (faker.number.float() < 0.92) {
        let cpf: string;
        do cpf = gerarCpf(faker);
        while (cpfs.has(cpf));
        cpfs.add(cpf);
        condutorId = faker.string.uuid();
        dados.condutores.push({
          id: condutorId,
          nome: faker.person.fullName(),
          cpf,
          cnh: faker.string.numeric(11),
          cnhValidade: deslocarMeses(ref, faker.number.int({ min: -2, max: 60 })),
          filialId: filial.id,
          ativo: true,
          simulado: true,
        });
      }

      const veiculoId = faker.string.uuid();
      dados.veiculos.push({
        id: veiculoId,
        placa: gerarPlaca(faker, placas),
        marca,
        modelo,
        ano: locado
          ? faker.number.int({ min: 2022, max: 2026 })
          : faker.number.int({ min: 2016, max: 2025 }),
        filialId: filial.id,
        departamentoId: departamentosRows.find((d) => d.codigo === dep.codigo)!.id,
        condutorId,
        situacao: faker.helpers.weightedArrayElement([
          { weight: 90, value: 'ativo' as const },
          { weight: 7, value: 'manutencao' as const },
          { weight: 3, value: 'inativo' as const },
        ]),
        kmAtual: locado
          ? faker.number.int({ min: 5_000, max: 90_000 })
          : faker.number.int({ min: 40_000, max: 250_000 }),
        simulado: true,
      });

      const inicio = deslocarMeses(ref, -faker.number.int({ min: 1, max: locado ? 30 : 96 }));
      dados.contratos.push({
        id: faker.string.uuid(),
        veiculoId,
        tipo,
        inicio,
        fim: locado ? deslocarMeses(inicio, faker.helpers.arrayElement([24, 36])) : null,
        valorMensal: locado ? faker.finance.amount({ min: 3_000, max: 7_500, dec: 2 }) : null,
        franquiaKmMensal: locado ? faker.helpers.arrayElement([2_500, 3_000, 4_000, 5_000]) : null,
        franquiaPneus: tipo === 'localiza' ? faker.helpers.arrayElement([4, 8]) : null,
        simulado: true,
      });
    }
  });

  return dados;
}
