// Pseudonimização determinística (LGPD, art. 13 §4) do export do Prime. Cada dado pessoal vira
// um valor fictício calculado por HMAC-SHA256 com uma chave secreta: a mesma pessoa vira sempre
// o mesmo fictício, entre arquivos e entre execuções. NÃO é anonimização: quem tem a chave e um
// palpite (ex.: todos os CPFs possíveis) consegue refazer o HMAC e achar o original, então o
// resultado continua sendo dado pessoal e a chave fica num cofre (docs/DADOS-REAIS.md).
// Troca: nome, CPF, CNH, RG, nascimento, emissão da CNH, telefone, e-mail, placa, chassi e
// RENAVAM. Cartão já sai do leitor só com os 4 últimos dígitos. Ficam reais: km, litros,
// valores, datas e horas, combustível, marca/modelo/tipo, unidades, postos e preços.
// Função pura (a chave entra como parâmetro); quem lê a variável de ambiente é o CLI.
import { createHmac } from 'node:crypto';
import { completarCpf, completarRenavam } from '@frota/domain';
import type { AbastecimentoPrime } from './abastecimentos';
import type { CondutorPrime } from './condutores';
import { chaveTexto } from './normalizar';
import type { VeiculoPrime } from './veiculos';

export const TAMANHO_MINIMO_CHAVE = 32;

const PRENOMES = [
  'Ana',
  'Antônio',
  'Beatriz',
  'Bruno',
  'Camila',
  'Carlos',
  'Cláudia',
  'Daniel',
  'Débora',
  'Eduardo',
  'Elaine',
  'Fábio',
  'Fernanda',
  'Gabriel',
  'Gisele',
  'Gustavo',
  'Helena',
  'Igor',
  'Isabela',
  'João',
  'Juliana',
  'Larissa',
  'Leandro',
  'Letícia',
  'Lucas',
  'Luciana',
  'Marcelo',
  'Mariana',
  'Mateus',
  'Natália',
  'Otávio',
  'Patrícia',
  'Paulo',
  'Rafael',
  'Renata',
  'Rodrigo',
  'Sabrina',
  'Sérgio',
  'Tatiane',
  'Thiago',
  'Vanessa',
  'Vinícius',
  'Wagner',
  'Yasmin',
];
const SOBRENOMES = [
  'Almeida',
  'Alves',
  'Andrade',
  'Araújo',
  'Barbosa',
  'Barros',
  'Batista',
  'Cardoso',
  'Carvalho',
  'Castro',
  'Correia',
  'Costa',
  'Cunha',
  'Dias',
  'Duarte',
  'Farias',
  'Fernandes',
  'Ferreira',
  'Freitas',
  'Garcia',
  'Gomes',
  'Lima',
  'Lopes',
  'Machado',
  'Martins',
  'Melo',
  'Mendes',
  'Monteiro',
  'Moreira',
  'Moura',
  'Nascimento',
  'Nogueira',
  'Oliveira',
  'Pereira',
  'Pinto',
  'Ramos',
  'Ribeiro',
  'Rocha',
  'Santos',
  'Silva',
  'Soares',
  'Sousa',
  'Teixeira',
  'Vieira',
];
/** Caracteres válidos de chassi (VIN sem I, O e Q). */
const VIN = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIA_MS = 86_400_000;

export type TipoIdentificador = 'pessoa' | 'veiculo' | 'chassi' | 'renavam';

export interface Anonimizador {
  /**
   * Identificador estável (HMAC, 32 hex) do dado original: chave de upsert de pessoa e
   * veículo sem guardar o original nem depender do fictício. Sem a chave não se volta ao
   * original. Veículo: a placa (normalizada aqui); chassi e RENAVAM têm tipo próprio.
   * Pessoa: o que o chamador escolher (ex.: `cpf:<11 dígitos>`).
   */
  identificador(tipo: TipoIdentificador, valor: string): string;
  nome(valor: string | null): string | null;
  /** `tentativa` > 0 gera outro fictício (colisão rara com um já usado). */
  cpf(valor: string | null, tentativa?: number): string | null;
  cnh(valor: string | null): string | null;
  rg(valor: string | null): string | null;
  /** Desloca de 1 a 180 dias para trás ou para frente (sempre o mesmo para a mesma data). */
  data(valor: Date | null): Date | null;
  /** DDI 999 (não atribuído) + DDD original + 9 dígitos: nunca toca o telefone de alguém. */
  telefone(valor: string | null): string | null;
  /** Domínio reservado `.invalid` (RFC 2606): nunca entrega e-mail a ninguém. */
  email(valor: string | null): string | null;
  /** `tentativa` > 0 gera outra placa (colisão rara com uma já usada). */
  placa(valor: string, tentativa?: number): string;
  chassi(valor: string | null): string | null;
  renavam(valor: string | null): string | null;
}

export function criarAnonimizador(chave: string): Anonimizador {
  if (typeof chave !== 'string' || chave.length < TAMANHO_MINIMO_CHAVE) {
    throw new Error(
      `Chave de pseudonimização ausente ou curta (mínimo ${TAMANHO_MINIMO_CHAVE} caracteres).`,
    );
  }
  /** Bytes pseudoaleatórios para (domínio, valor); `n` > 32 encadeia blocos. */
  const bytes = (dominio: string, valor: string, n = 32): Buffer => {
    const blocos: Buffer[] = [];
    for (let i = 0; blocos.length * 32 < n; i++) {
      blocos.push(
        createHmac('sha256', chave).update(`${dominio}\u0000${i}\u0000${valor}`).digest(),
      );
    }
    return Buffer.concat(blocos).subarray(0, n);
  };
  const digitos = (dominio: string, valor: string, n: number) =>
    [...bytes(dominio, valor, n)].map((b) => String(b % 10)).join('');
  const de = (alfabeto: string, b: number) => alfabeto[b % alfabeto.length]!;
  const so = (v: string) => v.replace(/\D/g, '');

  const comTentativa = (k: string, tentativa = 0) => (tentativa > 0 ? `${k}#${tentativa}` : k);

  return {
    identificador(tipo, valor) {
      const k =
        tipo === 'veiculo'
          ? valor.replace(/[\s-]/g, '').toUpperCase()
          : tipo === 'chassi'
            ? valor.trim().toUpperCase()
            : tipo === 'renavam'
              ? so(valor).padStart(11, '0')
              : valor.trim();
      return bytes(`id-${tipo}`, k, 16).toString('hex');
    },
    nome(valor) {
      if (!valor) return null;
      const b = bytes('nome', chaveTexto(valor), 6);
      const s1 = SOBRENOMES[b.readUInt16BE(2) % SOBRENOMES.length]!;
      let s2 = SOBRENOMES[b.readUInt16BE(4) % SOBRENOMES.length]!;
      if (s2 === s1) s2 = SOBRENOMES[(b.readUInt16BE(4) + 1) % SOBRENOMES.length]!;
      return `${PRENOMES[b.readUInt16BE(0) % PRENOMES.length]} ${s1} ${s2}`;
    },
    cpf(valor, tentativa = 0) {
      if (!valor) return null;
      const k = comTentativa(so(valor).padStart(11, '0'), tentativa);
      let base = digitos('cpf', k, 9);
      if (/^(\d)\1{8}$/.test(base)) base = `${base.slice(0, 8)}${(Number(base[8]) + 1) % 10}`;
      return completarCpf(base);
    },
    cnh(valor) {
      if (!valor) return null;
      const d = digitos('cnh', so(valor).padStart(11, '0'), 11);
      return d[0] === '0' ? `1${d.slice(1)}` : d;
    },
    rg(valor) {
      if (!valor) return null;
      const k = so(valor);
      if (!k) return null;
      const d = digitos('rg', k, k.length);
      return d[0] === '0' ? `1${d.slice(1)}` : d;
    },
    data(valor) {
      if (!valor) return null;
      const b = bytes('data', valor.toISOString(), 2);
      const dias = (b[0]! % 180) + 1;
      return new Date(valor.getTime() + (b[1]! % 2 === 0 ? dias : -dias) * DIA_MS);
    },
    telefone(valor) {
      if (!valor) return null;
      // normaliza antes: sem o 55 do país, ficam DDD (2) + número (8 ou 9)
      let d = so(valor);
      if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
      if (d.length < 10 || d.length > 11) return null;
      const ddd = d.slice(0, 2);
      return `999${ddd}9${digitos('telefone', d, 8)}`;
    },
    email(valor) {
      if (!valor) return null;
      return `pessoa.${bytes('email', valor.trim().toLowerCase(), 5).toString('hex')}@anonimo.invalid`;
    },
    placa(valor, tentativa = 0) {
      const k = valor.replace(/[\s-]/g, '').toUpperCase();
      const b = bytes('placa', comTentativa(k, tentativa), 7);
      const l = (i: number) => de(LETRAS, b[i]!);
      const n = (i: number) => String(b[i]! % 10);
      const mercosul = /^[A-Z]{3}\d[A-Z]\d{2}$/.test(k);
      return `${l(0)}${l(1)}${l(2)}${n(3)}${mercosul ? l(4) : n(4)}${n(5)}${n(6)}`;
    },
    chassi(valor) {
      if (!valor) return null;
      const k = valor.trim().toUpperCase();
      const wmi = /^[A-HJ-NPR-Z0-9]{3}/.test(k) && k.length === 17 ? k.slice(0, 3) : '9ZZ';
      const b = bytes('chassi', k, 14);
      return wmi + [...b].map((x) => de(VIN, x)).join('');
    },
    renavam(valor) {
      if (!valor) return null;
      return completarRenavam(digitos('renavam', so(valor).padStart(11, '0'), 10));
    },
  };
}

export function anonimizarVeiculo(a: Anonimizador, v: VeiculoPrime): VeiculoPrime {
  return {
    ...v,
    placa: a.placa(v.placa),
    chassi: a.chassi(v.chassi),
    renavam: a.renavam(v.renavam),
  };
}

export function anonimizarCondutor(a: Anonimizador, c: CondutorPrime): CondutorPrime {
  return {
    ...c,
    nome: a.nome(c.nome)!,
    cpf: a.cpf(c.cpf),
    cnh: a.cnh(c.cnh)!,
    rg: a.rg(c.rg),
    nascimento: a.data(c.nascimento),
    cnhEmissao: a.data(c.cnhEmissao),
    telefone: a.telefone(c.telefone),
    email: a.email(c.email),
  };
}

export function anonimizarAbastecimento(
  a: Anonimizador,
  x: AbastecimentoPrime,
): AbastecimentoPrime {
  return {
    ...x,
    placa: a.placa(x.placa),
    veiculo: {
      ...x.veiculo,
      chassi: a.chassi(x.veiculo.chassi),
      renavam: a.renavam(x.veiculo.renavam),
    },
    condutor: {
      ...x.condutor,
      nome: a.nome(x.condutor.nome),
      cpf: a.cpf(x.condutor.cpf),
      cnh: a.cnh(x.condutor.cnh),
    },
  };
}
