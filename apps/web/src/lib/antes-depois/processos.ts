// Comparativo de processos do "Antes x depois": passos de "hoje" (papel, planilha e WhatsApp)
// e com a FrotAI, com tempos ESTIMADOS a partir do desafio (2-3 h no fechamento). É texto fixo
// de apresentação, não medição: a tela marca como simulado até o piloto validar com o cliente.

export type IdProcesso = 'fechamento' | 'checklist' | 'atendimento';

export interface PassoProcesso {
  texto: string;
  tempo: string;
}

export interface ProcessoAntesDepois {
  id: IdProcesso;
  rotulo: string;
  hoje: { passos: PassoProcesso[]; total: string };
  depois: { passos: PassoProcesso[]; total: string };
  ganho: string;
  ganhoNota: string;
}

const p = (texto: string, tempo: string): PassoProcesso => ({ texto, tempo });

export const PROCESSOS: readonly ProcessoAntesDepois[] = [
  {
    id: 'fechamento',
    rotulo: 'Fechamento mensal',
    hoje: {
      passos: [
        p('Entrar no portal da Localiza e baixar as faturas', '20 min'),
        p('Baixar faturas da Transamérica e as NF por e-mail', '20 min'),
        p('Exportar o relatório do Prime por filial', '20 min'),
        p('Organizar os arquivos de cada uma das 20 filiais', '25 min'),
        p('Conferir valores na planilha', '35 min'),
        p('Juntar os PDFs numa ferramenta online', '15 min'),
        p('Inserir a assinatura', '5 min'),
        p('Enviar ao financeiro', '5 min'),
      ],
      total: '8 etapas · ~2 h 25 min',
    },
    depois: {
      passos: [
        p('Coleta e leitura dos documentos (XML sem IA; PDF com IA)', '0 min'),
        p('Revisar só as divergências apontadas', '8 min'),
        p('Assinar e enviar os pacotes por filial', '2 min'),
      ],
      total: '3 etapas · ~10 min',
    },
    ganho: '-93% de tempo',
    ganhoNota: 'e sem retrabalho quando o atendimento interrompe o fechamento',
  },
  {
    id: 'checklist',
    rotulo: 'Checklist',
    hoje: {
      passos: [
        p('Imprimir a folha A4 do checklist', '5 min'),
        p('Preencher à mão na entrega do veículo', '10 min'),
        p('Fotografar o veículo com o celular pessoal', '5 min'),
        p('Mandar as fotos pelo WhatsApp', '5 min'),
        p('Gestor salvar as fotos numa pasta', '10 min'),
        p('Pedir as fotos de novo quando o formato muda', '-'),
      ],
      total: '6 etapas · ~35 min por veículo',
    },
    depois: {
      passos: [
        p('Condutor abre o app e segue as fotos guiadas (funciona sem sinal)', '2 min'),
        p('Hash, data, GPS e responsável gravados sozinhos', '0 min'),
        p('Atrasou? O Prime bloqueia o abastecimento até concluir', '0 min'),
      ],
      total: '1 etapa humana · ~2 min',
    },
    ganho: 'cobertura acima de 90%',
    ganhoNota: 'bloqueio no Prime garante adesão; fotos comparáveis semana a semana',
  },
  {
    id: 'atendimento',
    rotulo: 'Atendimento',
    hoje: {
      passos: [
        p('Condutor manda mensagem no WhatsApp', '-'),
        p('Gestor lê entre outras conversas', 'horas'),
        p('Resolve de cabeça, por telefone', '-'),
        p('Nada fica registrado', '-'),
      ],
      total: 'invisível · sem dados',
    },
    depois: {
      passos: [
        p('Mensagem vira chamado com categoria sugerida', 'na hora'),
        p('Gestão confirma, define prazo e responde pelo WhatsApp', '~5 min'),
        p('Fila mostra volume, prazo e causas recorrentes', 'contínuo'),
      ],
      total: 'rastreável · com SLA',
    },
    ganho: '100% dos atendimentos registrados',
    ganhoNota: 'tempo de resposta e causas recorrentes passam a ser medidos',
  },
];

export function processoPorId(id: string | undefined): ProcessoAntesDepois {
  return PROCESSOS.find((x) => x.id === id) ?? PROCESSOS[0]!;
}
