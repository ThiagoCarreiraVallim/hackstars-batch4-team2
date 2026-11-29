// Rascunho do checklist no celular (fotos em memória até o envio; nada de localStorage para
// imagem) e as validações do cliente. As mesmas regras de km rodam no servidor (envio.ts).
import type { ModeloCampo } from './api';
import type { SituacaoPreValidacao } from './pre-validacao';

export type SimNao = 'sim' | 'nao';

export interface FotoCapturada {
  posicao: string;
  blob: Blob;
  sha256: string;
  mimetype: string;
  capturadaEm: string;
  latitude: number | null;
  longitude: number | null;
  /** Resultado da pré-validação logo depois da captura (#86). */
  validacao?: ValidacaoFoto;
}

export interface ValidacaoFoto {
  situacao: SituacaoPreValidacao;
  /** validacao_token da API; null = sem análise (a foto vai para o worker). */
  token: string | null;
  /** Reprovada e o condutor tocou em "Usar assim mesmo" (a gestão confere). */
  usadaAssimMesmo?: boolean;
}

export interface Rascunho {
  /** uuid do rascunho = Idempotency-Key do envio. */
  id: string;
  veiculoId: string;
  realizadoEm: string;
  km: string;
  respostas: Record<string, SimNao>;
  itensNok: string[];
  fotos: Record<string, FotoCapturada>;
  /** Pré-validações reprovadas até o envio (só a contagem vai para a auditoria). */
  preValidacoesReprovadas: number;
}

export function novoRascunho(
  veiculoId: string,
  agora = new Date(),
  id = crypto.randomUUID(),
): Rascunho {
  return {
    id,
    veiculoId,
    realizadoEm: agora.toISOString(),
    km: '',
    respostas: {},
    itensNok: [],
    fotos: {},
    preValidacoesReprovadas: 0,
  };
}

export const KM_FOLGA_MAXIMA = 5000;

/** Mensagem de erro do km ou null. */
export function validarKm(valor: string | number, kmAtual: number): string | null {
  const texto = String(valor).trim();
  if (!texto) return 'Informe o hodômetro (km).';
  const km = Number(texto);
  if (!Number.isInteger(km) || km < 0) return 'Digite o km só com números inteiros.';
  if (km < kmAtual)
    return `O km não pode ser menor que o último registrado (${kmAtual.toLocaleString('pt-BR')} km).`;
  if (km > kmAtual + KM_FOLGA_MAXIMA) return 'Confira o km: está muito acima do último registrado.';
  return null;
}

export interface ErroRascunho {
  campo: string;
  mensagem: string;
}

type Pergunta = ModeloCampo['perguntas'][number];
type Modelo = Pick<ModeloCampo, 'fotos' | 'perguntas'>;

export function errosFotos(
  fotos: Record<string, unknown>,
  modelo: Pick<ModeloCampo, 'fotos'>,
): ErroRascunho[] {
  return modelo.fotos
    .filter((f) => f.obrigatoria && !fotos[f.posicao])
    .map((f) => ({ campo: `foto_${f.posicao}`, mensagem: `Tire a foto: ${f.rotulo}.` }));
}

export function errosRespostas(
  respostas: Record<string, string | undefined>,
  perguntas: Pergunta[],
): ErroRascunho[] {
  return perguntas
    .filter((p) => respostas[p.codigo] !== 'sim' && respostas[p.codigo] !== 'nao')
    .map((p) => ({ campo: `pergunta_${p.codigo}`, mensagem: `Responda: ${p.rotulo}` }));
}

/** Tudo que impede o envio (o botão não chama a API se houver erro). */
export function validarRascunho(r: Rascunho, modelo: Modelo, kmAtual: number): ErroRascunho[] {
  const km = validarKm(r.km, kmAtual);
  return [
    ...errosFotos(r.fotos, modelo),
    ...(km ? [{ campo: 'km', mensagem: km }] : []),
    ...errosRespostas(r.respostas, modelo.perguntas),
  ];
}

/** "Vamos abrir um chamado de Pneu automaticamente." quando a resposta é o problema. */
export function avisoChamado(p: Pergunta, resposta: SimNao | undefined): string | null {
  if (!p.abreChamado || !p.categoriaChamado || resposta !== p.problemaQuando) return null;
  return `Vamos abrir um chamado de ${p.categoriaChamado} automaticamente.`;
}

export function alternarItem(itens: string[], codigo: string): string[] {
  return itens.includes(codigo) ? itens.filter((i) => i !== codigo) : [...itens, codigo];
}

/** Protocolo do chamado: o da API (C5) ou os 8 primeiros caracteres do id. */
export function protocoloDoChamado(c: { id: string; protocolo: string | null }): string {
  return c.protocolo ?? c.id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/** Metadados do envio (as imagens vão como arquivos `foto`, na mesma ordem). */
export function dadosDoEnvio(r: Rascunho, modelo: Pick<ModeloCampo, 'fotos'>) {
  const fotos = modelo.fotos.map((f) => r.fotos[f.posicao]).filter((f): f is FotoCapturada => !!f);
  return {
    dados: {
      id: r.id,
      veiculo_id: r.veiculoId,
      km: Number(r.km),
      respostas: Object.entries(r.respostas).map(([item, valor]) => ({ item, valor })),
      itens_nok: r.itensNok,
      realizado_em: r.realizadoEm,
      pre_validacoes_reprovadas: r.preValidacoesReprovadas,
      fotos: fotos.map((f) => ({
        posicao: f.posicao,
        sha256: f.sha256,
        mimetype: f.mimetype,
        capturada_em: f.capturadaEm,
        latitude: f.latitude,
        longitude: f.longitude,
        ...(f.validacao?.token ? { validacao_token: f.validacao.token } : {}),
      })),
    },
    arquivos: fotos.map((f) => f.blob),
  };
}

export function formDoEnvio(r: Rascunho, modelo: Pick<ModeloCampo, 'fotos'>): FormData {
  const { dados, arquivos } = dadosDoEnvio(r, modelo);
  const form = new FormData();
  form.set('dados', JSON.stringify(dados));
  arquivos.forEach((b, i) => form.append('foto', b, `${dados.fotos[i]!.posicao}.jpg`));
  return form;
}
