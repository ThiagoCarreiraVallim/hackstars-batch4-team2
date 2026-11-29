import { describe, expect, it } from 'vitest';
import { MODELO, VEICULO } from './__fixtures__/modelo';
import {
  alternarItem,
  avisoChamado,
  dadosDoEnvio,
  formDoEnvio,
  novoRascunho,
  protocoloDoChamado,
  validarKm,
  validarRascunho,
  type FotoCapturada,
} from './rascunho';

const foto = (posicao: string): FotoCapturada => ({
  posicao,
  blob: new Blob([posicao], { type: 'image/jpeg' }),
  sha256: 'a'.repeat(64),
  mimetype: 'image/jpeg',
  capturadaEm: '2026-11-25T14:00:00.000Z',
  latitude: null,
  longitude: null,
});

const completo = () => ({
  ...novoRascunho(
    VEICULO.id,
    new Date('2026-11-25T14:00:00Z'),
    '11111111-1111-4111-8111-111111111111',
  ),
  km: '18300',
  respostas: { luz_alerta: 'nao', pneus_bom_estado: 'sim' } as const,
  fotos: Object.fromEntries(MODELO.fotos.map((f) => [f.posicao, foto(f.posicao)])),
});

describe('validarKm', () => {
  it('obrigatório, inteiro, ≥ atual e ≤ atual + 5.000', () => {
    expect(validarKm('', 100)).toBe('Informe o hodômetro (km).');
    expect(validarKm('10.5', 100)).toMatch(/inteiros/);
    expect(validarKm('99', 100)).toBe('O km não pode ser menor que o último registrado (100 km).');
    expect(validarKm(5101, 100)).toBe('Confira o km: está muito acima do último registrado.');
    expect(validarKm('5100', 100)).toBeNull();
  });
});

describe('validarRascunho', () => {
  it('sem foto obrigatória, sem km e sem resposta: uma mensagem para cada', () => {
    const r = novoRascunho(VEICULO.id);
    const erros = validarRascunho(r, MODELO, VEICULO.kmAtual).map((e) => e.mensagem);
    expect(erros).toEqual([
      'Tire a foto: Frente.',
      'Tire a foto: Traseira.',
      'Tire a foto: Painel.',
      'Informe o hodômetro (km).',
      'Responda: Luz de alerta acesa no painel?',
      'Responda: Pneus em bom estado?',
    ]);
  });

  it('completo passa', () => {
    expect(validarRascunho(completo(), MODELO, VEICULO.kmAtual)).toEqual([]);
  });
});

describe('perguntas, itens e protocolo', () => {
  it('aviso de chamado só na resposta problema', () => {
    const pneu = MODELO.perguntas[1]!;
    expect(avisoChamado(pneu, 'nao')).toBe('Vamos abrir um chamado de Pneu automaticamente.');
    expect(avisoChamado(pneu, 'sim')).toBeNull();
    expect(avisoChamado({ ...pneu, abreChamado: false }, 'nao')).toBeNull();
  });

  it('alterna item e monta protocolo', () => {
    expect(alternarItem(['a'], 'a')).toEqual([]);
    expect(alternarItem(['a'], 'b')).toEqual(['a', 'b']);
    expect(
      protocoloDoChamado({ id: 'ab12cd34-0000-4000-8000-000000000000', protocolo: null }),
    ).toBe('AB12CD34');
    expect(protocoloDoChamado({ id: 'x', protocolo: 'CH-1' })).toBe('CH-1');
  });
});

describe('envio', () => {
  it('fotos na ordem do modelo, respostas em lista e FormData com um arquivo por foto', () => {
    const { dados, arquivos } = dadosDoEnvio(completo(), MODELO);
    expect(dados.fotos.map((f) => f.posicao)).toEqual(['frente', 'traseira', 'painel_hodometro']);
    expect(dados.km).toBe(18_300);
    expect(dados.respostas).toContainEqual({ item: 'pneus_bom_estado', valor: 'sim' });
    expect(arquivos).toHaveLength(3);
    const form = formDoEnvio(completo(), MODELO);
    expect(JSON.parse(String(form.get('dados'))).id).toBe('11111111-1111-4111-8111-111111111111');
    expect(form.getAll('foto')).toHaveLength(3);
  });

  it('#86: token da pré-validação por foto e a contagem de reprovadas', () => {
    const r = completo();
    r.fotos.frente = { ...r.fotos.frente!, validacao: { situacao: 'aprovada', token: 'tok' } };
    r.fotos.traseira = { ...r.fotos.traseira!, validacao: { situacao: 'indefinida', token: null } };
    r.preValidacoesReprovadas = 2;
    const { dados } = dadosDoEnvio(r, MODELO);
    expect(dados.pre_validacoes_reprovadas).toBe(2);
    expect(dados.fotos[0]).toMatchObject({ posicao: 'frente', validacao_token: 'tok' });
    expect(dados.fotos[1]).not.toHaveProperty('validacao_token');
  });
});
