import { beforeEach, describe, expect, it } from 'vitest';
import {
  CATEGORIAS_CAMPO,
  abrirChamadoCampo,
  entradaChamadoCampoSchema,
  obterChamadoCampo,
  reiniciarChamadosCampo,
  textoPrioridade,
} from './chamados-campo';
import { listarChamados, reiniciarChamados } from './operacao';

describe('chamado aberto pelo condutor (mock)', () => {
  beforeEach(() => {
    reiniciarChamados();
    reiniciarChamadosCampo();
  });

  it('tem 6 categorias, cada uma com prioridade e prazo', () => {
    expect(CATEGORIAS_CAMPO).toHaveLength(6);
    expect(textoPrioridade(CATEGORIAS_CAMPO[0])).toBe(
      'Prioridade alta: a gestão de frota responde em até 30 min.',
    );
    expect(textoPrioridade(CATEGORIAS_CAMPO[2])).toContain('média');
  });

  it('abre o chamado #319, entra no quadro da gestão e pode ser consultado', async () => {
    const r = await abrirChamadoCampo(
      {
        placa: 'QBX-4F21',
        categoria: 'pneu',
        descricao: 'Furou o pneu traseiro, estepe murcho.',
        gps: 'ok',
        latitude: '-12.1',
        longitude: '-55.4',
        precisao: '12',
        audio: { tipo: 'audio/webm', bytes: 20_000 },
      },
      'João Pereira',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.chamado).toMatchObject({
      numero: 319,
      codigo: '#319',
      placa: 'QBX4F21',
      gps: 'ok',
      audio: true,
      foto: false,
    });
    const quadro = await listarChamados();
    expect(quadro[0]).toMatchObject({ numero: 319, coluna: 'novo', categoria: 'Pneus' });
    expect(await obterChamadoCampo(319)).toEqual(r.chamado);
    expect(await obterChamadoCampo(999)).toBeNull();
  });

  it('sem descrição usa o rótulo da categoria; GPS negado não guarda ponto', async () => {
    const r = await abrirChamadoCampo(
      { placa: 'QBX4F21', categoria: 'outro', gps: 'negado', latitude: '-12' },
      'João Pereira',
    );
    expect(r.ok && r.chamado.descricao).toBe('Outro');
    const e = entradaChamadoCampoSchema.parse({
      placa: 'QBX4F21',
      categoria: 'luz',
      gps: 'ok',
      latitude: '',
    });
    expect(e).toMatchObject({ gps: 'indisponivel', latitude: null, longitude: null });
  });

  it('recusa categoria, placa e anexo inválidos com mensagem por campo', async () => {
    const r = await abrirChamadoCampo(
      { placa: 'x', categoria: 'nada', audio: { tipo: 'video/mp4', bytes: 10 } },
      'João',
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros)).toEqual(expect.arrayContaining(['placa', 'categoria', 'audio']));
    const fora = await abrirChamadoCampo({ placa: 'ZZZ9Z99', categoria: 'pneu' }, 'João');
    expect(fora).toEqual({ ok: false, erros: { placa: 'Veículo não encontrado na frota.' } });
  });
});
