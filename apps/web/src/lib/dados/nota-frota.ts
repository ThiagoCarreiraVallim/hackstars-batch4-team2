// Nota da Frota por filial (0 a 100), proposta do escopo atual (docs/ESCOPO-ATUAL.md): usa só
// dados que o MVP já coleta. Mock no formato da API: GET /painel/nota-frota responde em
// snake_case; a resposta passa pelo schema zod abaixo e vira camelCase para as telas. Valores
// SIMULADOS. A regra (pesos e escala) é candidata a ir para @frota/domain com a API.
import type { Tom } from '@frota/ui';
import { z } from 'zod';
import { EMPRESAS_GRUPO, listarFiliais, type EmpresaGrupo } from './veiculos';

export const COMPONENTES_NOTA = [
  { id: 'checklistsEmDia', rotulo: 'Checklists em dia', peso: 0.3 },
  { id: 'chamadosNoPrazo', rotulo: 'Chamados no prazo', peso: 0.25 },
  { id: 'cadastrosCompletos', rotulo: 'Cadastros completos', peso: 0.25 },
  { id: 'tempoResposta', rotulo: 'Tempo de resposta', peso: 0.2 },
] as const;
export type ComponenteNota = (typeof COMPONENTES_NOTA)[number]['id'];

/** Tempo de resposta vira pontos: até 30 min = 100; 4 h ou mais = 0; linear no meio. */
export function pontosTempoResposta(minutos: number): number {
  if (minutos <= 30) return 100;
  if (minutos >= 240) return 0;
  return Math.round(((240 - minutos) / 210) * 100);
}

/** Nota 0-100: média ponderada dos 4 componentes (já em pontos 0-100). */
export function calcularNotaFrota(pontos: Record<ComponenteNota, number>): number {
  const soma = COMPONENTES_NOTA.reduce(
    (s, c) => s + Math.min(100, Math.max(0, pontos[c.id])) * c.peso,
    0,
  );
  return Math.round(soma);
}

/** Faixa da nota para cor e texto: ≥ 85 boa, ≥ 70 atenção, abaixo crítica. */
export function faixaNota(nota: number): { tom: Tom; rotulo: string } {
  if (nota >= 85) return { tom: 'sucesso', rotulo: 'Boa' };
  if (nota >= 70) return { tom: 'atencao', rotulo: 'Atenção' };
  return { tom: 'critico', rotulo: 'Crítica' };
}

const pct = z.number().min(0).max(100);

/** Contrato da resposta da API (snake_case). */
export const notaFrotaRespostaSchema = z.object({
  periodo: z.string().regex(/^\d{4}-\d{2}$/),
  pesos: z.object({
    checklists_em_dia: z.number(),
    chamados_no_prazo: z.number(),
    cadastros_completos: z.number(),
    tempo_resposta: z.number(),
  }),
  filiais: z.array(
    z.object({
      filial: z.string().min(1),
      empresa: z.enum(EMPRESAS_GRUPO.map((e) => e.id) as [EmpresaGrupo, ...EmpresaGrupo[]]),
      checklists_em_dia_pct: pct,
      chamados_no_prazo_pct: pct,
      cadastros_completos_pct: pct,
      tempo_resposta_min: z.number().nonnegative(),
      nota: z.number().int().min(0).max(100),
      nota_mes_anterior: z.number().int().min(0).max(100),
    }),
  ),
  simulado: z.literal(true),
});
export type NotaFrotaResposta = z.infer<typeof notaFrotaRespostaSchema>;

export interface NotaFilial {
  filial: string;
  empresa: EmpresaGrupo;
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
  simulado: true;
}

/** Valor estável de 0 a 1 a partir do nome (só para gerar o mock). */
function ruido(texto: string, sal: number): number {
  let h = 2166136261 ^ sal;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Resposta SIMULADA da API, montada a partir das filiais da frota mock. */
export async function respostaNotaFrota(): Promise<NotaFrotaResposta> {
  const filiais = await listarFiliais();
  return {
    periodo: '2026-11',
    pesos: {
      checklists_em_dia: 0.3,
      chamados_no_prazo: 0.25,
      cadastros_completos: 0.25,
      tempo_resposta: 0.2,
    },
    filiais: filiais.map((f) => {
      const checklists = Math.round(62 + ruido(f.cidade, 1) * 37);
      const chamados = Math.round(70 + ruido(f.cidade, 2) * 30);
      const cadastros = Math.round(75 + ruido(f.cidade, 3) * 25);
      const tempo = Math.round(18 + ruido(f.cidade, 4) * 150);
      const nota = calcularNotaFrota({
        checklistsEmDia: checklists,
        chamadosNoPrazo: chamados,
        cadastrosCompletos: cadastros,
        tempoResposta: pontosTempoResposta(tempo),
      });
      return {
        filial: f.cidade,
        empresa: f.empresa,
        checklists_em_dia_pct: checklists,
        chamados_no_prazo_pct: chamados,
        cadastros_completos_pct: cadastros,
        tempo_resposta_min: tempo,
        nota,
        nota_mes_anterior: Math.max(
          0,
          Math.min(100, nota + Math.round((ruido(f.cidade, 5) - 0.6) * 12)),
        ),
      };
    }),
    simulado: true,
  };
}

const formatarMinutos = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;

/** Converte a resposta da API (snake_case) para a tela, com ranking. */
export function lerNotaFrota(resposta: unknown): NotaFrota {
  const r = notaFrotaRespostaSchema.parse(resposta);
  const ranking = r.filiais
    .map((f) => ({
      filial: f.filial,
      empresa: f.empresa,
      empresaNome: EMPRESAS_GRUPO.find((e) => e.id === f.empresa)!.nome,
      nota: f.nota,
      variacao: f.nota - f.nota_mes_anterior,
      posicao: 0,
      componentes: [
        {
          id: 'checklistsEmDia' as const,
          rotulo: 'Checklists em dia',
          pontos: f.checklists_em_dia_pct,
          detalhe: `${f.checklists_em_dia_pct}% dos veículos`,
        },
        {
          id: 'chamadosNoPrazo' as const,
          rotulo: 'Chamados no prazo',
          pontos: f.chamados_no_prazo_pct,
          detalhe: `${f.chamados_no_prazo_pct}% dentro do SLA`,
        },
        {
          id: 'cadastrosCompletos' as const,
          rotulo: 'Cadastros completos',
          pontos: f.cadastros_completos_pct,
          detalhe: `${f.cadastros_completos_pct}% de pessoas e veículos`,
        },
        {
          id: 'tempoResposta' as const,
          rotulo: 'Tempo de resposta',
          pontos: pontosTempoResposta(f.tempo_resposta_min),
          detalhe: `1ª resposta em ${formatarMinutos(f.tempo_resposta_min)}`,
        },
      ],
    }))
    .sort((a, b) => b.nota - a.nota || a.filial.localeCompare(b.filial))
    .map((f, i) => ({ ...f, posicao: i + 1 }));
  const mediaGrupo = Math.round(ranking.reduce((s, f) => s + f.nota, 0) / (ranking.length || 1));
  const [ano, mes] = r.periodo.split('-');
  return { periodo: `${mes}/${ano}`, mediaGrupo, ranking, simulado: true };
}

/** GET /painel/nota-frota. */
export async function obterNotaFrota(): Promise<NotaFrota> {
  return lerNotaFrota(await respostaNotaFrota());
}
