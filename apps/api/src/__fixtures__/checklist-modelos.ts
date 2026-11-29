import {
  ChecklistModelosRepositorio,
  type ModeloVigente,
  type PerguntaDoModelo,
} from '../checklists/checklist-modelos.repositorio';
import { MODELO_C1 } from './cenario';

export const PERGUNTAS_FALSAS: PerguntaDoModelo[] = [
  {
    codigo: 'barulho_defeito',
    rotulo: 'Algum barulho ou defeito?',
    problemaQuando: 'sim',
    abreChamado: true,
    categoriaChamado: 'Motor',
  },
  {
    codigo: 'luz_alerta',
    rotulo: 'Luz de alerta acesa no painel?',
    problemaQuando: 'sim',
    abreChamado: true,
    categoriaChamado: 'Luz de alerta',
  },
  {
    codigo: 'pneus_bom_estado',
    rotulo: 'Pneus em bom estado?',
    problemaQuando: 'nao',
    abreChamado: true,
    categoriaChamado: 'Pneu',
  },
  {
    codigo: 'so_registro',
    rotulo: 'Pergunta sem chamado?',
    problemaQuando: 'sim',
    abreChamado: false,
    categoriaChamado: null,
  },
];

export const MODELO_VIGENTE_FALSO: ModeloVigente = {
  id: MODELO_C1,
  versao: 1,
  nome: 'Checklist semanal (C1)',
  fotos: [
    {
      id: '7f000000-0000-4000-8000-000000000001',
      posicao: 'frente',
      rotulo: 'Frente',
      instrucao: 'Pegue a frente.',
      obrigatoria: true,
      ordem: 1,
    },
    {
      id: '7f000000-0000-4000-8000-000000000005',
      posicao: 'painel_hodometro',
      rotulo: 'Painel',
      instrucao: 'Pegue o painel.',
      obrigatoria: true,
      ordem: 5,
    },
  ],
  perguntas: PERGUNTAS_FALSAS,
  itens: [{ codigo: 'farol_esquerdo', rotulo: 'Farol esquerdo', bloco: 'Luzes e sinais' }],
};

export class ChecklistModelosRepositorioFalso extends ChecklistModelosRepositorio {
  modelo: ModeloVigente | null = MODELO_VIGENTE_FALSO;
  async vigente() {
    return this.modelo;
  }
}
