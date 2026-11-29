import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ABASTECIMENTO_JSON,
  CHAMADO_JSON,
  CHECKLIST_JSON,
  CONDUTOR_JSON,
  FICHA_JSON,
  SEMANA_JSON,
} from '@/lib/veiculos-api/__fixtures__/respostas';
import {
  abastecimentoSchema,
  chamadoSchema,
  chavesParaCamel,
  checklistSchema,
  condutorFichaSchema,
  fichaSchema,
  semanaSchema,
  type DadosAbas,
  type Ficha,
} from '@/lib/veiculos-api/api';
import { AbasFicha, CabecalhoFicha, CartaoCrlv, KpisFicha } from './ficha-veiculo';

const FICHA = fichaSchema.parse(chavesParaCamel(FICHA_JSON));
const SEMANA = semanaSchema.parse(chavesParaCamel(SEMANA_JSON));
const AGORA = new Date('2026-11-28T15:00:00Z');
const DADOS: DadosAbas = {
  condutores: [condutorFichaSchema.parse(chavesParaCamel(CONDUTOR_JSON))],
  checklists: [checklistSchema.parse(chavesParaCamel(CHECKLIST_JSON))],
  abastecimentos: [abastecimentoSchema.parse(chavesParaCamel(ABASTECIMENTO_JSON))],
  chamados: [chamadoSchema.parse(chavesParaCamel(CHAMADO_JSON))],
  eventos: [
    { em: AGORA, tipo: 'chamado', texto: 'Chamado ABCDEF12 · Pneu', href: '/chamados?id=x' },
  ],
};
const VAZIO: DadosAbas = {
  condutores: [],
  checklists: [],
  abastecimentos: [],
  chamados: [],
  eventos: [],
};
const aba = (nome: string, dados = DADOS, extra: Partial<Parameters<typeof AbasFicha>[0]> = {}) =>
  renderToStaticMarkup(
    <AbasFicha ficha={FICHA} dados={dados} aba={nome} agora={AGORA} {...extra} />,
  );

describe('cabeçalho e KPIs da ficha', () => {
  it('departamento, frota, placa grande, detalhes e selos', () => {
    const html = renderToStaticMarkup(<CabecalhoFicha ficha={FICHA} semana={SEMANA} />);
    expect(html).toContain('Serviços · frota locada · Sinop');
    expect(html).toContain('RQP-3E45');
    expect(html).toContain('Volkswagen Polo · flex · tanque de 52 L · ano 2024');
    expect(html).toContain('Checklist · Entregue');
    expect(html).toContain('CRLV · Vence em breve');
    const semAno: Ficha = {
      ...FICHA,
      ano: null,
      cartaoStatus: 'bloqueado',
      cartaoMotivo: 'checklist',
    };
    const outro = renderToStaticMarkup(<CabecalhoFicha ficha={semAno} />);
    expect(outro).toContain('ano não informado');
    expect(outro).toContain('Checklist —');
    expect(outro).toContain('Cartão bloqueado: checklist');
  });

  it('5 KPIs; próxima revisão sempre com o selo "estimado"', () => {
    const html = renderToStaticMarkup(
      <KpisFicha ficha={FICHA} semana={SEMANA} acaoIntervalo="AJUSTAR" />,
    );
    expect(html).toContain('+340 km no mês');
    expect(html).toContain('9,8 km/L');
    expect(html).toContain('pelos últimos 90 dias');
    expect(html).toContain('R$ 490,00');
    expect(html).toContain('2 abastecimentos no mês');
    expect(html).toContain('20.000 km');
    expect(html).toContain('em cerca de 44 dias');
    expect(html).toContain('estimado');
    expect(html).toContain('AJUSTAR');
    expect(html).toContain('até sex 17h');
    const semDado = renderToStaticMarkup(
      <KpisFicha
        ficha={{
          ...FICHA,
          consumoKmL: null,
          kmNoMes: null,
          revisao: { ...FICHA.revisao, dias: null },
        }}
      />,
    );
    expect(semDado).toContain('—');
    expect(semDado).toContain('sem abastecimento no mês');
    expect(semDado).toContain('faltam 1.760 km');
    expect(semDado).toContain('estimado');
  });
});

describe('cartão do CRLV', () => {
  it('pílula de validade, liberação e "Baixar CRLV" só com arquivo', () => {
    const html = renderToStaticMarkup(<CartaoCrlv ficha={FICHA} acoes="ACOES" />);
    expect(html).toContain('Documento do veículo (CRLV)');
    expect(html).toContain('Vence em breve');
    expect(html).toContain('Não liberado');
    expect(html).toContain('31/12/2026');
    expect(html).toContain('2026');
    expect(html).toContain(`href="/veiculos/${FICHA.id}/crlv"`);
    expect(html).toContain('O condutor só vê o CRLV depois de liberado.');
    expect(html).toContain('ACOES');
    const semArquivo = renderToStaticMarkup(
      <CartaoCrlv
        ficha={{
          ...FICHA,
          crlv: {
            situacao: 'sem_documento',
            vencimento: null,
            situacaoVencimento: 'sem_documento',
            documento: null,
          },
        }}
      />,
    );
    expect(semArquivo).not.toContain('Baixar CRLV');
    expect(semArquivo).toContain('Sem documento');
  });
});

describe('abas da ficha', () => {
  it('condutores: principal, telefone mascarado, CNH; aviso para quem não edita', () => {
    const html = aba('condutores');
    for (const t of [
      'Condutores',
      'Checklists',
      'Abastecimentos',
      'Chamados',
      'Bloqueios',
      'Linha do tempo',
    ]) {
      expect(html).toContain(t);
    }
    expect(html).toContain('principal');
    expect(html).toContain('(65) •••••-0001');
    expect(html).toContain('válida');
    expect(html).toContain('Quem vincula condutores é o Gestor de Frota.');
    expect(html).toContain('qualquer condutor vinculado pode enviar');
    expect(aba('condutores', DADOS, { editarCondutores: 'EDITAR' })).toContain('EDITAR');
    expect(aba('condutores', VAZIO)).toContain('Nenhum condutor vinculado.');
  });

  it('checklists, abastecimentos (Prime), chamados, bloqueios e linha do tempo', () => {
    const checklists = aba('checklists');
    expect(checklists).toContain('Pneu dianteiro');
    expect(checklists).toContain('bbbbbbbb');
    const abast = aba('abastecimentos');
    expect(abast).toContain('Prime · atualizado há 3 h');
    expect(abast).toContain('Bloqueado');
    expect(abast).toContain('Acima da capacidade do tanque');
    expect(abast).toContain('R$ 250,00');
    const chamados = aba('chamados');
    expect(chamados).toContain('ABCDEF12');
    expect(chamados).toContain('Pessoa Simulada A');
    const bloqueios = aba('bloqueios');
    expect(bloqueios).toContain('Acima da capacidade do tanque');
    const linha = aba('linha');
    expect(linha).toContain('href="/chamados?id=x"');
  });

  it('checklist recusado: riscado, "Recusado" com motivo e sem botão de recusar', () => {
    const recusado = checklistSchema.parse(
      chavesParaCamel({
        ...CHECKLIST_JSON,
        id: 'ck-recusado',
        prazo_situacao: 'recusado',
        recusado_em: '2026-11-28T14:00:00Z',
        motivo_recusa: 'Fotos de outro veículo',
      }),
    );
    const dados = { ...DADOS, checklists: [recusado, ...DADOS.checklists] };
    const recusar = (c: { id: string }) => (
      <button data-recusar={c.id}>Recusar e pedir novo</button>
    );
    const h = aba('checklists', dados, { recusarChecklist: recusar });
    expect(h).toContain('data-recusado="true"');
    expect(h).toContain('line-through');
    expect(h).toContain('Recusado');
    expect(h).toContain('Fotos de outro veículo');
    expect(h).not.toContain('data-recusar="ck-recusado"');
    expect(h).toContain(`data-recusar="${DADOS.checklists[0]!.id}"`);
    // sem permissão: nenhuma coluna de ação
    expect(aba('checklists', dados)).not.toContain('data-recusar');
  });

  it('abas vazias', () => {
    expect(aba('checklists', VAZIO)).toContain('Nenhum checklist para este veículo.');
    expect(aba('abastecimentos', VAZIO)).toContain('Nenhum abastecimento no período.');
    expect(aba('chamados', VAZIO)).toContain('Nenhum chamado para este veículo.');
    expect(aba('bloqueios', VAZIO)).toContain('Nenhum bloqueio registrado.');
    expect(aba('linha', VAZIO)).toContain('Nenhum evento registrado.');
    // aba desconhecida cai em condutores
    expect(aba('xyz', VAZIO)).toContain('Nenhum condutor vinculado.');
  });
});
