import { describe, expect, it } from 'vitest';
import { lerPessoa, lerVeiculo } from './formulario';

const form = (campos: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) {
    for (const item of Array.isArray(v) ? v : [v]) f.append(k, item);
  }
  return f;
};

const pessoa = {
  nome: 'Rita Simulada',
  papel: 'condutor',
  filial_id: 'f1',
  celulares: '(65) 98888-0002; 65 97777-0003',
  cnh_validade: '03/2028',
  veiculo_id: 'v1',
  cota_litros_mes: '120',
};

describe('lerPessoa', () => {
  it('nova pessoa vira o corpo da API', () => {
    expect(lerPessoa(form(pessoa), 'criar')).toEqual({
      ok: true,
      corpo: {
        nome: 'Rita Simulada',
        cargo: null,
        papel: 'condutor',
        filial_id: 'f1',
        setor_id: null,
        setor_ids: [],
        cnh_validade: '03/2028',
        celulares: '(65) 98888-0002; 65 97777-0003',
        veiculo_id: 'v1',
        cota_litros_mes: 120,
      },
    });
  });

  it('lista os erros na ordem do formulário', () => {
    const r = lerPessoa(
      form({
        papel: 'gestor_filial',
        celulares: '12345',
        cnh_validade: '13/2028',
        cota_litros_mes: 'x',
      }),
      'criar',
    );
    expect(r).toEqual({
      ok: false,
      erros: [
        'Informe o nome.',
        'Escolha a filial.',
        'Marque pelo menos um setor para o gestor.',
        'Celular inválido: 12345. Use DDD + número.',
        'Validade da CNH no formato mm/aaaa.',
        'Cota de combustível entre 1 e 2000 litros.',
      ],
    });
    expect(lerPessoa(form({ ...pessoa, celulares: '' }), 'criar')).toMatchObject({
      erros: ['Informe pelo menos um celular.'],
    });
  });

  it('correção: celulares em branco ficam como estão; gestor leva os setores', () => {
    const semSetores = lerPessoa(form({ ...pessoa, papel: 'gestor_filial' }), 'corrigir');
    expect(semSetores.ok && semSetores.corpo).toMatchObject({ setor_ids: [] });
    const r = lerPessoa(
      form({ ...pessoa, celulares: '', papel: 'gestor_filial', setor_ids: ['s1', 's2'] }),
      'corrigir',
    );
    expect(r.ok && r.corpo).toMatchObject({ papel: 'gestor_filial', setor_ids: ['s1', 's2'] });
    expect(r.ok && 'celulares' in r.corpo).toBe(false);
    expect(r.ok && 'veiculo_id' in r.corpo).toBe(false);
  });
});

const veiculo = {
  placa: 'abc-1d23',
  marca: 'Fiat',
  modelo: 'Strada',
  combustivel: 'flex',
  capacidade_tanque_l: '55,5',
  filial_id: 'f1',
  frota: 'locada',
  locadora: 'localiza',
  km_atual: '1200',
  crlv_disponivel: 'on',
  crlv_validade: '10/2027',
  condutor_id: '',
  cota_litros_mes: '200',
};

describe('lerVeiculo', () => {
  it('normaliza a placa e monta o contrato pela locadora', () => {
    const r = lerVeiculo(form(veiculo), 'criar');
    expect(r.ok && r.corpo).toMatchObject({
      placa: 'ABC1D23',
      capacidade_tanque_l: 55.5,
      contrato: 'localiza',
      km_atual: 1200,
      crlv_disponivel: true,
      crlv_validade: '10/2027',
      condutor_id: null,
      cota_litros_mes: 200,
    });
  });

  it('erros da placa, tanque, locadora e CRLV', () => {
    const r = lerVeiculo(
      form({
        placa: 'AB12',
        frota: 'locada',
        crlv_disponivel: 'on',
        km_atual: '-1',
        cota_litros_mes: '0',
      }),
      'corrigir',
    );
    expect(r).toEqual({
      ok: false,
      erros: [
        'Placa inválida. Use ABC-1D23 ou ABC-1234.',
        'Informe a marca.',
        'Informe o modelo.',
        'Escolha a filial.',
        'Informe a capacidade do tanque.',
        'Hodômetro em km inteiros.',
        'Escolha a locadora.',
        'Validade do CRLV: Use o formato mm/aaaa.',
        'Cota de combustível entre 1 e 5000 litros.',
      ],
    });
  });

  it('correção de veículo próprio não manda condutor nem cota', () => {
    const r = lerVeiculo(form({ ...veiculo, frota: 'propria', crlv_disponivel: '' }), 'corrigir');
    expect(r.ok && r.corpo).toMatchObject({ contrato: 'proprio', crlv_disponivel: false });
    expect(r.ok && 'cota_litros_mes' in r.corpo).toBe(false);
  });
});
