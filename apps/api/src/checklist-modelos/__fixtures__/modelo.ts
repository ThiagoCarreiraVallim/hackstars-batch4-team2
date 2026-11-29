// Modelo de checklist sintético (SIMULADO) para os testes do versionamento: 3 fotos, um bloco
// de perguntas Sim/Não, um bloco OK/NOK e um item de texto.
import type { ModeloCompleto } from '../versionamento';

export const MODELO_ID = '7c000000-0000-4000-8000-0000000000a1';
export const BLOCO_PERGUNTAS_ID = '7d000000-0000-4000-8000-0000000000a1';
export const BLOCO_LUZES_ID = '7d000000-0000-4000-8000-0000000000a2';
export const BLOCO_OUTROS_ID = '7d000000-0000-4000-8000-0000000000a3';
export const P_BARULHO = '7e000000-0000-4000-8000-0000000000a1';
export const P_PNEUS = '7e000000-0000-4000-8000-0000000000a2';
export const I_FAROL = '7e000000-0000-4000-8000-0000000000a3';
export const I_TEXTO = '7e000000-0000-4000-8000-0000000000a4';
export const F_FRENTE = '7f000000-0000-4000-8000-0000000000a1';
export const F_TRASEIRA = '7f000000-0000-4000-8000-0000000000a2';
export const F_PAINEL = '7f000000-0000-4000-8000-0000000000a5';

export const CRIADO_EM = new Date('2026-11-01T12:00:00Z');

export function modeloFalso(m: Partial<ModeloCompleto> = {}): ModeloCompleto {
  return {
    id: MODELO_ID,
    codigo: 'c1-semanal',
    nome: 'Checklist semanal (C1)',
    descricao: null,
    categoria: 'obrigatorio',
    obrigatorio: true,
    periodicidadeDias: 7,
    toleranciaHoras: 0,
    versao: 1,
    ativo: true,
    regras: [
      { se: { item: 'km', resposta: 'divergente' }, entao: 'pedir_foto', alvo: 'painel_hodometro' },
      { se: { item: 'barulho_defeito', resposta: 'sim' }, entao: 'abrir_chamado', alvo: 'Motor' },
      { se: { item: 'pneus_bom_estado', resposta: 'nao' }, entao: 'abrir_chamado' },
    ],
    atualizadoPor: 'seed',
    atualizadoPorNome: null,
    criadoEm: CRIADO_EM,
    blocos: [
      { id: BLOCO_PERGUNTAS_ID, titulo: 'Perguntas da semana', ordem: 0, ativo: true },
      { id: BLOCO_LUZES_ID, titulo: 'Luzes e sinais', ordem: 1, ativo: true },
      { id: BLOCO_OUTROS_ID, titulo: 'Outros', ordem: 2, ativo: true },
    ],
    itens: [
      {
        id: P_BARULHO,
        blocoId: BLOCO_PERGUNTAS_ID,
        codigo: 'barulho_defeito',
        rotulo: 'Algum barulho ou defeito?',
        tipo: 'sim_nao',
        obrigatorio: true,
        opcoes: null,
        ordem: 1,
        ativo: true,
      },
      {
        id: P_PNEUS,
        blocoId: BLOCO_PERGUNTAS_ID,
        codigo: 'pneus_bom_estado',
        rotulo: 'Pneus em bom estado?',
        tipo: 'sim_nao',
        obrigatorio: true,
        opcoes: null,
        ordem: 2,
        ativo: true,
      },
      {
        id: I_FAROL,
        blocoId: BLOCO_LUZES_ID,
        codigo: 'farol_esquerdo',
        rotulo: 'Farol esquerdo',
        tipo: 'ok_nok',
        obrigatorio: false,
        opcoes: null,
        ordem: 1,
        ativo: true,
      },
      {
        id: I_TEXTO,
        blocoId: BLOCO_OUTROS_ID,
        codigo: 'outros_problemas',
        rotulo: 'Outros problemas',
        tipo: 'texto',
        obrigatorio: false,
        opcoes: null,
        ordem: 1,
        ativo: true,
      },
    ],
    fotos: [
      {
        id: F_FRENTE,
        posicao: 'frente',
        rotulo: 'Frente',
        instrucao: 'Pegue a frente.',
        fotosModelo: ['modelos/frente.jpg'],
        obrigatoria: true,
        ordem: 1,
        ativo: true,
      },
      {
        id: F_TRASEIRA,
        posicao: 'traseira',
        rotulo: 'Traseira',
        instrucao: 'Pegue a traseira.',
        fotosModelo: [],
        obrigatoria: true,
        ordem: 2,
        ativo: true,
      },
      {
        id: F_PAINEL,
        posicao: 'painel_hodometro',
        rotulo: 'Painel (hodômetro)',
        instrucao: 'Pegue o painel.',
        fotosModelo: [],
        obrigatoria: true,
        ordem: 5,
        ativo: true,
      },
    ],
    ...m,
  };
}

/** Gerador de ids determinístico para os testes. */
export function idsSequenciais(): () => string {
  let n = 0;
  return () => `9a000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}
