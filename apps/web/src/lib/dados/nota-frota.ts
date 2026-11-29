// Nota da Frota por filial (0 a 100) para o painel: GET /painel/nota-frota (F13) com pesos
// 30/30/20/20 (checklists em dia, chamados no prazo, cadastros completos, chamados com
// responsável) e faixas 85/65. Com a API configurada (API_URL), lê de lá; sem ela (dev sem
// backend, testes) ou se a API falhar, usa a resposta SIMULADA abaixo, no mesmo formato.
import type { Tom } from '@frota/ui';
import { notaRespostaSchema, type NotaResposta } from '../metas/api';
import { obterIndicadoresApi } from '../metas/cliente';
import { mesAtualMt, somarMeses } from '../metas/filtros';
import { EMPRESAS_GRUPO, listarFiliais } from './veiculos';

export const COMPONENTES_NOTA = [
  { id: 'checklistsEmDia', codigo: 'checklists_em_dia', rotulo: 'Checklists em dia', peso: 0.3 },
  { id: 'chamadosNoPrazo', codigo: 'chamados_no_prazo', rotulo: 'Chamados no prazo', peso: 0.3 },
  {
    id: 'cadastrosCompletos',
    codigo: 'cadastros_completos',
    rotulo: 'Cadastros completos',
    peso: 0.2,
  },
  {
    id: 'chamadosComResponsavel',
    codigo: 'chamados_com_responsavel',
    rotulo: 'Chamados com responsável',
    peso: 0.2,
  },
] as const;
export type ComponenteNota = (typeof COMPONENTES_NOTA)[number]['id'];

/** Nota 0-100: média ponderada dos 4 componentes (já em pontos 0-100). */
export function calcularNotaFrota(pontos: Record<ComponenteNota, number>): number {
  const soma = COMPONENTES_NOTA.reduce(
    (s, c) => s + Math.min(100, Math.max(0, pontos[c.id])) * c.peso,
    0,
  );
  return Math.round(soma);
}

/** Faixa da nota para cor e texto: ≥ 85 boa, ≥ 65 atenção, abaixo crítica. */
export function faixaNota(nota: number): { tom: Tom; rotulo: string } {
  if (nota >= 85) return { tom: 'sucesso', rotulo: 'Boa' };
  if (nota >= 65) return { tom: 'atencao', rotulo: 'Atenção' };
  return { tom: 'critico', rotulo: 'Crítica' };
}

/** Contrato da resposta da API (snake_case). */
export const notaFrotaRespostaSchema = notaRespostaSchema;
export type NotaFrotaResposta = NotaResposta;

export interface NotaFilial {
  filial: string;
  /** Id da empresa do grupo (amazonia, araguaia, tratormaq) ou o nome que a API mandou. */
  empresa: string;
  empresaNome: string;
  nota: number;
  variacao: number;
  /** Posição no ranking (1 = melhor). */
  posicao: number;
  componentes: { id: ComponenteNota; rotulo: string; pontos: number; detalhe: string }[];
}

export interface NotaFrota {
  periodo: string;
  /** Média do grupo, ponderada por filial. */
  mediaGrupo: number;
  ranking: NotaFilial[];
  simulado: boolean;
}

/** Valor estável de 0 a 1 a partir do nome (só para gerar o mock). */
function ruido(texto: string, sal: number): number {
  let h = 2166136261 ^ sal;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const faixaApi = (nota: number) => (nota >= 85 ? 'boa' : nota >= 65 ? 'atencao' : 'critica');

/** Resposta SIMULADA da API (mesmo formato), montada a partir das filiais da frota mock. */
export async function respostaNotaFrota(mes = '2026-11', deslocamento = 0): Promise<unknown> {
  const filiais = await listarFiliais();
  const itens = filiais.map((f) => {
    const v = {
      checklistsEmDia: Math.round(62 + ruido(f.cidade, 1) * 37),
      chamadosNoPrazo: Math.round(70 + ruido(f.cidade, 2) * 30),
      cadastrosCompletos: Math.round(75 + ruido(f.cidade, 3) * 25),
      chamadosComResponsavel: Math.round(55 + ruido(f.cidade, 4) * 45),
    };
    if (deslocamento) {
      const d = Math.round((ruido(f.cidade, 5) - 0.6) * 12);
      for (const k of Object.keys(v) as ComponenteNota[])
        v[k] = Math.max(0, Math.min(100, v[k] - d));
    }
    const nota = calcularNotaFrota(v);
    return {
      chave: f.id,
      rotulo: f.cidade,
      empresa: EMPRESAS_GRUPO.find((e) => e.id === f.empresa)!.nome,
      nota,
      faixa: faixaApi(nota),
      motivo: `Nota ${nota}.`,
      componentes: COMPONENTES_NOTA.map((c) => ({
        codigo: c.codigo,
        rotulo: c.rotulo,
        valor: v[c.id] / 100,
        peso: c.peso * 100,
        pontos: v[c.id] * c.peso,
        detalhe: `${v[c.id]}%`,
      })),
    };
  });
  const media = Math.round(itens.reduce((s, i) => s + i.nota, 0) / (itens.length || 1));
  return {
    periodo: { de: mes, ate: mes },
    pesos: {
      checklists_em_dia: 30,
      chamados_no_prazo: 30,
      cadastros_completos: 20,
      chamados_com_responsavel: 20,
    },
    geral: { nota: media, faixa: faixaApi(media), componentes: [], motivo: `Nota ${media}.` },
    itens,
  };
}

const idEmpresa = (nome: string | null | undefined) =>
  EMPRESAS_GRUPO.find((e) => e.nome === nome)?.id ?? nome ?? 'sem_empresa';

/** Converte a resposta da API (snake_case) para a tela, com ranking e variação. */
export function lerNotaFrota(resposta: unknown, anterior?: unknown, simulado = false): NotaFrota {
  const r = notaFrotaRespostaSchema.parse(resposta);
  const ant = anterior ? notaFrotaRespostaSchema.parse(anterior) : null;
  const ranking = r.itens
    .filter((i) => i.nota !== null)
    .map((i) => {
      const nota = Math.round(i.nota!);
      const antes = ant?.itens.find((a) => a.chave === i.chave)?.nota;
      return {
        filial: i.rotulo,
        empresa: idEmpresa(i.empresa),
        empresaNome: i.empresa ?? 'Sem empresa',
        nota,
        variacao: antes === null || antes === undefined ? 0 : nota - Math.round(antes),
        posicao: 0,
        componentes: COMPONENTES_NOTA.map((c) => {
          const comp = i.componentes.find((x) => x.codigo === c.codigo);
          return {
            id: c.id,
            rotulo: c.rotulo,
            pontos:
              comp?.valor === null || comp?.valor === undefined ? 0 : Math.round(comp.valor * 100),
            detalhe: comp?.detalhe ?? 'sem dado no período',
          };
        }),
      };
    })
    .sort((a, b) => b.nota - a.nota || a.filial.localeCompare(b.filial))
    .map((f, i) => ({ ...f, posicao: i + 1 }));
  const mediaGrupo = Math.round(ranking.reduce((s, f) => s + f.nota, 0) / (ranking.length || 1));
  const [ano, mes] = r.periodo.ate.split('-');
  return { periodo: `${mes}/${ano}`, mediaGrupo, ranking, simulado };
}

async function simulada(): Promise<NotaFrota> {
  return lerNotaFrota(await respostaNotaFrota(), await respostaNotaFrota('2026-10', 1), true);
}

/** GET /painel/nota-frota (mês atual e o anterior, para a variação). */
export async function obterNotaFrota(
  env: Record<string, string | undefined> = process.env,
): Promise<NotaFrota> {
  if (!env.API_URL) return simulada();
  try {
    const api = obterIndicadoresApi('pagina');
    const mes = mesAtualMt(new Date());
    const anterior = somarMeses(mes, -1);
    const [atual, antes] = await Promise.all([
      api.get('/painel/nota-frota', notaFrotaRespostaSchema, { de: mes, ate: mes }),
      api.get('/painel/nota-frota', notaFrotaRespostaSchema, { de: anterior, ate: anterior }),
    ]);
    const nota = lerNotaFrota(atual, antes);
    // o painel precisa de ao menos uma filial; sem dado real, mostra a simulada
    return nota.ranking.length ? nota : simulada();
  } catch {
    return simulada();
  }
}
