// Linhas da tabela "O que melhorou desde que a FrotAI entrou". Três vêm medidas da API; as
// outras três são metas fixas, que ainda precisam ser medidas no piloto com o cliente.
import type { IndicadoresAntesDepois } from './api';

export type Situacao = 'medido' | 'meta';

export interface LinhaAntesDepois {
  indicador: string;
  antes: string;
  depois: string;
  situacao: Situacao;
}

export const RODAPE =
  '"Medido" vem do uso do sistema. "Meta" ainda precisa ser medida no piloto de 30 dias, junto com o cliente.';

const pct = (p: number | null) => (p === null ? 'sem chamados no período' : `${p}%`);

export function linhasAntesDepois(i: IndicadoresAntesDepois): LinhaAntesDepois[] {
  return [
    {
      indicador: 'Tempo para fechar o mês',
      antes: '2 h a 2 dias',
      depois: 'meta: cerca de 10 min',
      situacao: 'meta',
    },
    {
      indicador: 'Veículos com checklist em dia',
      antes: 'não medido',
      depois: `${i.checklistsEmDia.parte} de ${i.checklistsEmDia.total} hoje`,
      situacao: 'medido',
    },
    {
      indicador: 'Chamados com responsável',
      antes: 'sem controle',
      depois: pct(i.chamadosComResponsavel.pct),
      situacao: 'medido',
    },
    {
      indicador: 'Chamados no prazo',
      antes: 'sem controle',
      depois: pct(i.chamadosNoPrazo.pct),
      situacao: 'medido',
    },
    {
      indicador: 'Tempo entre ocorrência e registro',
      antes: 'dias, pelo WhatsApp',
      depois: 'minutos',
      situacao: 'meta',
    },
    {
      indicador: 'Dados sem digitação',
      antes: 'próximo de 0%',
      depois: 'WhatsApp e checklist registram direto',
      situacao: 'meta',
    },
  ];
}

/** A tela não marca dado simulado (#88): o campo `simulado` da API fica só no backend. */
export function seloSituacao(situacao: Situacao): { texto: string; variante: 'ok' | 'atencao' } {
  return situacao === 'meta'
    ? { texto: 'Meta', variante: 'atencao' }
    : { texto: 'Medido', variante: 'ok' };
}

/** Sem veículo no escopo não há o que medir: a tela mostra o estado vazio. */
export function semVeiculos(i: IndicadoresAntesDepois): boolean {
  return i.checklistsEmDia.total === 0;
}
