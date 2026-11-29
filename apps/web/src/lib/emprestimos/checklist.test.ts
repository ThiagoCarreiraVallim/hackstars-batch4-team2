import { describe, expect, it } from 'vitest';
import type { FotoCapturada } from '../campo/checklist/rascunho';
import { tarefa } from './__fixtures__/emprestimos';
import {
  errosDoChecklist,
  formDoChecklist,
  rascunhoVazio,
  rotuloEtapa,
  textoTarefa,
} from './checklist';

const foto = (posicao: string): FotoCapturada => ({
  posicao,
  blob: new Blob(['x'], { type: 'image/jpeg' }),
  sha256: 'a'.repeat(64),
  mimetype: 'image/jpeg',
  capturadaEm: '2025-11-28T12:00:00.000Z',
  latitude: null,
  longitude: null,
});

describe('checklist do empréstimo no celular', () => {
  it('erros com as mesmas mensagens da API', () => {
    expect(
      errosDoChecklist(tarefa(), {
        ...rascunhoVazio(),
        km: '12.000',
        fotos: { traseira: foto('traseira') },
      }),
    ).toEqual([
      'Falta a foto: Frente.',
      'O hodômetro não pode ser menor que 12.345 km.',
      'Informe o nível de combustível.',
      'Responda: Algum dano novo na lataria?',
      'Responda: Pneus em bom estado?',
    ]);
    const completo = {
      km: '12.400',
      nivel: 'C' as const,
      respostas: { dano_lataria: 'nao' as const, pneus_ok: 'sim' as const },
      observacoes: '',
      fotos: { frente: foto('frente'), traseira: foto('traseira') },
    };
    expect(errosDoChecklist(tarefa(), completo)).toEqual([]);
    const form = formDoChecklist(tarefa(), completo);
    expect(JSON.parse(String(form.get('dados')))).toMatchObject({
      etapa: 'saida',
      km: 12_400,
      nivel_combustivel: 'C',
      observacoes: null,
      respostas: [
        { item: 'dano_lataria', valor: 'nao' },
        { item: 'pneus_ok', valor: 'sim' },
      ],
      fotos: [{ posicao: 'frente' }, { posicao: 'traseira' }],
    });
    expect(form.getAll('foto')).toHaveLength(2);
    expect(errosDoChecklist(tarefa(), { ...completo, km: '' })).toEqual(['Informe o hodômetro.']);
  });

  it('textos da tarefa', () => {
    expect(rotuloEtapa('saida')).toBe('saída');
    expect(rotuloEtapa('devolucao')).toBe('devolução');
    expect(textoTarefa(tarefa())).toBe(
      'O Comercial está emprestando este veículo ao Serviços. Responsável: Marta.',
    );
    expect(textoTarefa(tarefa({ etapa: 'devolucao', responsavel: null }))).toBe(
      'O Serviços está devolvendo este veículo ao Comercial.',
    );
  });
});
