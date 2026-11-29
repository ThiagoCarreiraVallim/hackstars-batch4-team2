// Modelo vigente simulado (formato de GET /checklist-modelos/vigente). SIMULADO.
import { modeloSchema } from '../api';

export const MODELO_API = {
  id: '7c000000-0000-4000-8000-000000000001',
  versao: 1,
  nome: 'Checklist semanal (C1)',
  fotos: [
    {
      posicao: 'traseira',
      rotulo: 'Traseira',
      instrucao: 'Pegue a traseira.',
      obrigatoria: true,
      ordem: 2,
    },
    {
      posicao: 'frente',
      rotulo: 'Frente',
      instrucao: 'Pegue a frente.',
      obrigatoria: true,
      ordem: 1,
    },
    {
      posicao: 'painel_hodometro',
      rotulo: 'Painel',
      instrucao: 'Pegue o painel.',
      obrigatoria: true,
      ordem: 3,
    },
  ],
  perguntas: [
    {
      codigo: 'luz_alerta',
      rotulo: 'Luz de alerta acesa no painel?',
      problema_quando: 'sim',
      abre_chamado: true,
      categoria_chamado: 'Luz de alerta',
    },
    {
      codigo: 'pneus_bom_estado',
      rotulo: 'Pneus em bom estado?',
      problema_quando: 'nao',
      abre_chamado: true,
      categoria_chamado: 'Pneu',
    },
  ],
  itens: [
    { codigo: 'farol_esquerdo', rotulo: 'Farol esquerdo', bloco: 'Luzes e sinais' },
    { codigo: 'buzina', rotulo: 'Buzina', bloco: 'Luzes e sinais' },
  ],
};

export const MODELO = modeloSchema.parse(MODELO_API);

export const VEICULO = {
  id: 'c1000000-0000-4000-8000-000000000005',
  placa: 'RQP3E45',
  modelo: 'Polo',
  kmAtual: 18_240,
};
export const CONDUTOR = 'c0000000-0000-4000-8000-000000000006';
