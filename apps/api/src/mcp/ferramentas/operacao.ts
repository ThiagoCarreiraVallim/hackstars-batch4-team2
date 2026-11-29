// Checklist semanal (C2) e chamados (C5): o que está pendente na operação.
import {
  CHECKLIST_SEMANA_STATUS,
  ETAPAS_CHAMADO,
  type ArtefatoDe,
  type EtapaChamado,
} from '@frota/domain';
import { z } from 'zod';
import { filtrosChamadosSchema } from '../../chamados/chamados.schema';
import type { ChamadosService } from '../../chamados/chamados.service';
import { filtrosSemanaSchema } from '../../checklists/checklists.schema';
import type { ChecklistSemanalService } from '../../checklists/semanal/checklist-semanal.service';
import {
  areaEntrada,
  diaBr,
  diaCuiaba,
  diaEntrada,
  ferramenta,
  type Ferramenta,
} from '../ferramenta';

type StatusSemana = (typeof CHECKLIST_SEMANA_STATUS)[number];

export const ROTULO_STATUS_SEMANA: Record<StatusSemana, string> = {
  entregue: 'entregue',
  pendente: 'pendente',
  vence_24h: 'vence em 24 h',
  em_aprovacao: 'em aprovação',
  bloqueado: 'bloqueado',
};

const TOM_SEMANA: Record<StatusSemana, 'ok' | 'alerta' | 'critico' | 'neutro'> = {
  entregue: 'ok',
  pendente: 'neutro',
  vence_24h: 'alerta',
  em_aprovacao: 'alerta',
  bloqueado: 'critico',
};

export const ROTULO_ETAPA: Record<EtapaChamado, string> = {
  novo: 'Novo',
  em_tratamento: 'Em tratamento',
  resolvido: 'Resolvido',
  cancelado: 'Cancelado',
};

const ABERTAS: readonly EtapaChamado[] = ['novo', 'em_tratamento'];

export function ferramentasOperacao(deps: {
  semanal: ChecklistSemanalService;
  chamados: ChamadosService;
}): Ferramenta[] {
  const { semanal, chamados } = deps;

  const checklists = ferramenta({
    nome: 'checklists_semana',
    titulo: 'Checklist semanal',
    descricao:
      'Situação do checklist semanal (prazo sexta 17 h, Cuiabá) por veículo: quem já entregou, quem falta, o que está em aprovação e os bloqueados. Sem `status`, lista só o que não foi entregue.',
    entrada: z.object({
      filialId: areaEntrada.filialId,
      departamentoId: areaEntrada.departamentoId,
      status: z.enum(CHECKLIST_SEMANA_STATUS).optional().describe('Só veículos nesta situação.'),
    }),
    artefato: 'list',
    escopos: ['painel:ler', 'checklists:ler'],
    async executar(args, { usuario, agora }) {
      const linhas = await semanal.semana(
        usuario,
        filtrosSemanaSchema.parse({ filialId: args.filialId, departamento: args.departamentoId }),
        agora,
      );
      const contagem = Object.fromEntries(
        CHECKLIST_SEMANA_STATUS.map((s) => [s, linhas.filter((l) => l.status === s).length]),
      ) as Record<StatusSemana, number>;
      const escolhidas = linhas.filter((l) =>
        args.status ? l.status === args.status : l.status !== 'entregue',
      );
      const prazo = linhas[0]?.prazo;
      const placar = CHECKLIST_SEMANA_STATUS.filter((s) => contagem[s] > 0)
        .map((s) => `${ROTULO_STATUS_SEMANA[s]}: ${contagem[s]}`)
        .join(' · ');
      const artefato: ArtefatoDe<'list'> = {
        kind: 'list',
        title: 'Checklist semanal',
        subtitle: placar || 'Nenhum veículo na área',
        ...(prazo ? { note: `Prazo: ${diaBr(diaCuiaba(prazo))} às 17 h (Cuiabá).` } : {}),
        items: escolhidas.slice(0, 200).map((l) => ({
          id: l.veiculoId,
          title: l.placa,
          subtitle: [l.modelo, l.departamento, l.usuarios.map((u) => u.nome).join(', ')]
            .filter(Boolean)
            .join(' · '),
          status: ROTULO_STATUS_SEMANA[l.status],
          tone: TOM_SEMANA[l.status],
          fields: [
            {
              label: 'Último checklist',
              value: l.ultimoChecklistEm ? diaBr(diaCuiaba(l.ultimoChecklistEm)) : null,
            },
            ...(l.aprovacaoAte
              ? [{ label: 'Aprovação até', value: diaBr(diaCuiaba(l.aprovacaoAte)) }]
              : []),
          ],
        })),
        total: escolhidas.length,
      };
      const placas = escolhidas
        .slice(0, 15)
        .map((l) => `${l.placa} (${ROTULO_STATUS_SEMANA[l.status]})`)
        .join(', ');
      const resumo = linhas.length
        ? `Checklist semanal de ${linhas.length} veículos: ${placar}.` +
          (placas
            ? ` ${args.status ? 'Nesta situação' : 'Faltam ou travados'}: ${placas}${escolhidas.length > 15 ? ', …' : ''}.`
            : '')
        : 'Nenhum veículo na área desta pessoa para o checklist semanal.';
      return { resumo, artefato };
    },
  });

  const chamadosResumo = ferramenta({
    nome: 'chamados_resumo',
    titulo: 'Resumo dos chamados',
    descricao:
      'Chamados de manutenção por categoria e etapa (novo, em tratamento), com os atrasados (fora do prazo da categoria). Por padrão só os abertos.',
    entrada: z.object({
      filialId: areaEntrada.filialId,
      departamentoId: areaEntrada.departamentoId,
      incluirResolvidos: z
        .boolean()
        .default(false)
        .describe('Conta também resolvidos e cancelados.'),
      desde: diaEntrada.optional().describe('Só chamados abertos a partir deste dia.'),
    }),
    artefato: 'report',
    escopos: ['painel:ler', 'chamados:gerir'],
    async executar(args, { usuario, agora }) {
      const lista = await chamados.listar(
        filtrosChamadosSchema.parse({
          filialId: args.filialId,
          departamentoId: args.departamentoId,
          desde: args.desde ? `${args.desde}T00:00:00-04:00` : undefined,
          limite: 500,
        }),
        usuario,
        agora,
      );
      const etapas = args.incluirResolvidos ? [...ETAPAS_CHAMADO] : [...ABERTAS];
      const considerados = lista.filter((c) => etapas.includes(c.etapa));
      const porCategoria = new Map<string, Record<string, number>>();
      for (const c of considerados) {
        const nome = c.categoriaNome ?? c.categoria;
        const linha =
          porCategoria.get(nome) ??
          Object.fromEntries([...etapas, 'atrasados', 'total'].map((k) => [k, 0]));
        linha[c.etapa] = (linha[c.etapa] ?? 0) + 1;
        if (c.atrasado) linha.atrasados = (linha.atrasados ?? 0) + 1;
        linha.total = (linha.total ?? 0) + 1;
        porCategoria.set(nome, linha);
      }
      const rows: Record<string, string | number>[] = [...porCategoria]
        .map(([categoria, n]): Record<string, string | number> => ({ ...n, categoria }))
        .sort((a, b) => Number(b.total) - Number(a.total));
      const soma = (k: string) => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
      const totals = Object.fromEntries([
        ['categoria', 'Total'],
        ...[...etapas, 'atrasados', 'total'].map((k) => [k, soma(k)]),
      ]);
      const atrasados = considerados.filter((c) => c.atrasado);
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: args.incluirResolvidos ? 'Chamados por categoria' : 'Chamados abertos',
        columns: [
          { key: 'categoria', label: 'Categoria' },
          ...etapas.map((e) => ({ key: e, label: ROTULO_ETAPA[e], unit: 'quantidade' as const })),
          { key: 'atrasados', label: 'Atrasados', unit: 'quantidade' },
          { key: 'total', label: 'Total', unit: 'quantidade' },
        ],
        rows,
        totals,
        ...(atrasados.length
          ? {
              note: `Atrasados: ${atrasados
                .slice(0, 10)
                .map((c) => `${c.protocolo}${c.placa ? ` (${c.placa})` : ''}`)
                .join(', ')}${atrasados.length > 10 ? ', …' : ''}`,
            }
          : {}),
      };
      const porEtapa = etapas.map((e) => `${ROTULO_ETAPA[e].toLowerCase()}: ${soma(e)}`).join(', ');
      const maiores = rows
        .slice(0, 3)
        .map((r) => `${r.categoria} (${r.total})`)
        .join(', ');
      const resumo = considerados.length
        ? `${considerados.length} chamados${args.incluirResolvidos ? '' : ' abertos'} (${porEtapa}); atrasados: ${atrasados.length}. Mais chamados em: ${maiores}.` +
          (atrasados.length
            ? ` Atrasados: ${atrasados
                .slice(0, 5)
                .map((c) => c.protocolo)
                .join(', ')}${atrasados.length > 5 ? ', …' : ''}.`
            : '')
        : 'Nenhum chamado com esses filtros na área desta pessoa.';
      return { resumo, artefato };
    },
  });

  return [checklists, chamadosResumo];
}
