// Varredura de texto livre antes de gravar a carga do Prime. Prefixo, unidade, subunidade,
// centro de custo, cargo e motivo de bloqueio são digitados pelo cliente e às vezes trazem o
// nome do condutor, a placa ou um documento. A pseudonimização só troca os campos pessoais
// conhecidos; aqui juntamos os valores pessoais ORIGINAIS da carga (nomes, partes de nome com
// 4+ letras, CPF com e sem máscara, CNH, RG, telefone, e-mail, cartão, placa nos dois formatos,
// chassi e RENAVAM) e dizemos se um texto contém algum deles, sem diferenciar caixa nem acento.
// Quem chama troca o campo por null. Função pura; nada aqui é gravado nem impresso.
import { formasDaPlaca } from '@frota/domain';
import type { AbastecimentoPrime } from './abastecimentos';
import type { CondutorPrime } from './condutores';
import { chaveTexto, digitosPrime, extrairLinhas, leitor } from './normalizar';
import type { VeiculoPrime } from './veiculos';

export interface ValoresPessoais {
  nomes: string[];
  /** CPF, CNH, RG, RENAVAM, cartão: em qualquer formato (só os dígitos contam). */
  documentos: string[];
  /** Só dígitos com DDD; o número sem DDD também é procurado. */
  telefones: string[];
  placas: string[];
  chassis: string[];
  emails: string[];
}

export interface Varredura {
  /** true = o texto contém algum valor pessoal da carga. */
  contem(texto: string | null | undefined): boolean;
  /** Quantos valores diferentes são procurados (para o log; nunca os valores). */
  readonly tamanho: number;
}

/** Parte de nome que conta sozinha: só letras e pelo menos 4 (evita "da", "dos", "ana"). */
const PARTE_NOME = /^[a-z]{4,}$/;
/** Documento com menos dígitos que isso daria falso positivo com qualquer número. */
const MINIMO_DIGITOS = 6;
/** Na sequência de todos os dígitos do texto (ignora pontos, traços e espaços). */
const MINIMO_DIGITOS_CORRIDOS = 8;

const tokens = (t: string) => t.split(/[^a-z0-9]+/).filter(Boolean);

function temFrase(texto: string, frase: string): boolean {
  for (let i = texto.indexOf(frase); i !== -1; i = texto.indexOf(frase, i + 1)) {
    const antes = texto[i - 1];
    const depois = texto[i + frase.length];
    if ((!antes || !/[a-z0-9]/.test(antes)) && (!depois || !/[a-z0-9]/.test(depois))) {
      return true;
    }
  }
  return false;
}

export function criarVarredura(v: ValoresPessoais): Varredura {
  /** Palavras inteiras (parte de nome, placa, chassi, documento). */
  const palavras = new Set<string>();
  /** Trechos com espaço ou pontuação (nome completo, CPF com máscara, e-mail, AAA-9999). */
  const frases = new Set<string>();
  /** Procurados na sequência de dígitos do texto ("66 9 9100-1001" → "66991001001"). */
  const corridos = new Set<string>();

  const documento = (valor: string) => {
    const d = valor.replace(/\D/g, '');
    for (const x of new Set([d, d.replace(/^0+/, '')])) {
      if (x.length < MINIMO_DIGITOS) continue;
      palavras.add(x);
      if (x.length >= MINIMO_DIGITOS_CORRIDOS) corridos.add(x);
    }
    if (d.length === 11) {
      frases.add(`${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`);
    }
  };

  for (const nome of v.nomes) {
    const k = chaveTexto(nome);
    if (!k) continue;
    if (k.includes(' ')) frases.add(k);
    for (const parte of k.split(' ')) if (PARTE_NOME.test(parte)) palavras.add(parte);
  }
  for (const d of v.documentos) documento(d);
  for (const t of v.telefones) {
    const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    documento(d);
    if (d.length >= 10) documento(d.slice(2));
  }
  for (const p of v.placas) {
    for (const forma of formasDaPlaca(p)) {
      const k = forma.toLowerCase();
      palavras.add(k);
      frases.add(`${k.slice(0, 3)}-${k.slice(3)}`);
    }
  }
  for (const c of v.chassis) {
    const k = chaveTexto(c);
    if (k.length >= 11) palavras.add(k);
  }
  for (const e of v.emails) {
    const k = chaveTexto(e);
    if (k.includes('@')) frases.add(k);
  }

  const cache = new Map<string, boolean>();
  const listaFrases = [...frases];
  const listaCorridos = [...corridos];
  return {
    tamanho: palavras.size + frases.size + corridos.size,
    contem(texto) {
      if (!texto) return false;
      const k = chaveTexto(texto);
      const salvo = cache.get(k);
      if (salvo !== undefined) return salvo;
      let achou = tokens(k).some((t) => palavras.has(t)) || listaFrases.some((f) => temFrase(k, f));
      if (!achou) {
        const digitos = k.replace(/\D/g, '');
        if (digitos.length >= MINIMO_DIGITOS_CORRIDOS) {
          achou = listaCorridos.some((d) => digitos.includes(d));
        }
      }
      cache.set(k, achou);
      return achou;
    },
  };
}

/** Colunas com o número completo do cartão (o leitor guarda só o final). */
const COLUNAS_CARTAO = ['nm_cartao_veiculo', 'nm_cartao_auxiliar_veiculo', 'numeroCartao'];

/** Números completos de cartão de um arquivo do export (para a varredura; nunca gravados). */
export function cartoesDoExport(json: unknown): string[] {
  const saida: string[] = [];
  for (const { dados } of extrairLinhas(json) ?? []) {
    const col = leitor(dados);
    for (const c of COLUNAS_CARTAO) {
      const d = digitosPrime(col(c));
      if (d && d.length >= MINIMO_DIGITOS_CORRIDOS) saida.push(d);
    }
  }
  return saida;
}

/** Junta os valores pessoais originais do que os leitores devolveram. */
export function valoresPessoaisPrime(entrada: {
  veiculos: VeiculoPrime[];
  condutores: CondutorPrime[];
  abastecimentos: AbastecimentoPrime[];
  cartoes?: string[];
}): ValoresPessoais {
  const v: ValoresPessoais = {
    nomes: [],
    documentos: [...(entrada.cartoes ?? [])],
    telefones: [],
    placas: [],
    chassis: [],
    emails: [],
  };
  const doc = (x: string | null) => x && v.documentos.push(x);
  for (const x of entrada.veiculos) {
    v.placas.push(x.placa);
    if (x.chassi) v.chassis.push(x.chassi);
    doc(x.renavam);
  }
  for (const c of entrada.condutores) {
    v.nomes.push(c.nome);
    doc(c.cpf);
    doc(c.cnh);
    doc(c.rg);
    if (c.telefone) v.telefones.push(c.telefone);
    if (c.email) v.emails.push(c.email);
  }
  for (const a of entrada.abastecimentos) {
    v.placas.push(a.placa);
    if (a.veiculo.chassi) v.chassis.push(a.veiculo.chassi);
    doc(a.veiculo.renavam);
    if (a.condutor.nome) v.nomes.push(a.condutor.nome);
    doc(a.condutor.cpf);
    doc(a.condutor.cnh);
  }
  return v;
}
