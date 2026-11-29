import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFalsa, falha, type Rotas } from '../__fixtures__/api-falsa';
import {
  MODELO,
  MODELO_ID,
  REGRA_GERAL,
  SUBUNIDADES,
  TANQUES,
  TANQUE_VEICULO,
  VEICULO_ID,
} from './__fixtures__/respostas';

const revalidatePath = vi.fn();
const obterSessao = vi.fn();
let falsa = apiFalsa({});
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('../sessao', () => ({ obterSessao }));
vi.mock('../metas/cliente', () => ({ obterIndicadoresApi: () => falsa.api }));

const {
  acaoCadastrarSubunidade,
  acaoSalvarChecklist,
  acaoSalvarRegras,
  acaoSalvarTanqueVeiculo,
  acaoSalvarTanques,
} = await import('./acoes');

const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};
const inicial = { ok: null };
const REGRAS = {
  horaInicio: '06:00',
  horaFim: '20:00',
  intervalo: '90',
  maximoDia: '2',
};
const usar = (rotas: Rotas) => {
  falsa = apiFalsa(rotas);
  return falsa.chamadas;
};

describe('ações de /configuracoes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    obterSessao.mockResolvedValue({ id: 'u1', nome: 'Ana', roles: ['gestao_frota'] });
  });

  it('sem veiculos:editar: nega no servidor e não chama a API', async () => {
    const chamadas = usar({});
    obterSessao.mockResolvedValue({ id: 'u2', nome: 'Carla', roles: ['gestor_filial'] });
    for (const acao of [acaoSalvarRegras, acaoSalvarTanques, acaoCadastrarSubunidade]) {
      expect(await acao(inicial, form({}))).toEqual({
        ok: false,
        mensagem: 'Seu perfil não altera as configurações.',
      });
    }
    expect(chamadas).toEqual([]);
  });

  it('regras: PATCH na geral existente, POST quando não há', async () => {
    let chamadas = usar({ [`PATCH /regras-abastecimento/${REGRA_GERAL.id}`]: REGRA_GERAL });
    const r = await acaoSalvarRegras(inicial, form({ ...REGRAS, id: REGRA_GERAL.id }));
    expect(r).toEqual({ ok: true, mensagem: 'Regras salvas (versão 4). Valem a partir de agora.' });
    expect(chamadas[0]!.corpo).toEqual({
      hora_inicio: '06:00',
      hora_fim: '20:00',
      intervalo_minimo_min: 90,
      max_por_dia: 2,
      faixas_km_l: {},
    });
    expect(revalidatePath).toHaveBeenCalledWith('/configuracoes');

    chamadas = usar({ 'POST /regras-abastecimento': { ...REGRA_GERAL, versao: 1 } });
    await acaoSalvarRegras(inicial, form(REGRAS));
    expect(chamadas[0]).toMatchObject({ metodo: 'POST', corpo: { escopo: 'geral' } });
  });

  it('regras: erro de campo não chama a API; erro da API vira mensagem', async () => {
    const chamadas = usar({ 'POST /regras-abastecimento': falha(400, 'hora inválida') });
    const r = await acaoSalvarRegras(inicial, form({ ...REGRAS, maximoDia: '99' }));
    expect(r).toMatchObject({ ok: false, erros: { maximoDia: 'Entre 1 e 20 por dia.' } });
    expect(chamadas).toEqual([]);
    expect(await acaoSalvarRegras(inicial, form(REGRAS))).toEqual({
      ok: false,
      mensagem: 'hora inválida',
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('tanques: PATCH só no que mudou', async () => {
    const [hilux, strada] = TANQUES;
    const chamadas = usar({
      'GET /tanques-modelo': TANQUES,
      [`PATCH /tanques-modelo/${hilux!.id}`]: { ...hilux, capacidade_l: 76 },
    });
    const r = await acaoSalvarTanques(
      inicial,
      form({ [`tanque:${hilux!.id}`]: '76', [`tanque:${strada!.id}`]: '55' }),
    );
    expect(r).toEqual({ ok: true, mensagem: '1 tanque atualizado.' });
    expect(chamadas.filter((c) => c.metodo === 'PATCH')).toEqual([
      { metodo: 'PATCH', caminho: `/tanques-modelo/${hilux!.id}`, corpo: { capacidade_l: 76 } },
    ]);
    expect(
      await acaoSalvarTanques(inicial, form({ [`tanque:${strada!.id}`]: '55' })),
    ).toMatchObject({ ok: true, mensagem: 'Nenhuma capacidade mudou.' });
    expect(
      await acaoSalvarTanques(inicial, form({ [`tanque:${strada!.id}`]: '-1' })),
    ).toMatchObject({ ok: false, erros: { [`tanque:${strada!.id}`]: 'Maior que 0.' } });
  });

  it('subunidade: cadastra com o código normalizado; 409 da API vira mensagem', async () => {
    let chamadas = usar({ 'POST /subunidades': SUBUNIDADES[0] });
    const r = await acaoCadastrarSubunidade(
      inicial,
      form({ tipo: 'centro_custo', codigo: 'CC-SRV', nome: 'Serviços' }),
    );
    expect(r).toEqual({ ok: true, mensagem: 'Centro de custo cc_srv · Serviços cadastrado.' });
    expect(chamadas[0]!.corpo).toEqual({
      tipo: 'centro_custo',
      codigo: 'cc_srv',
      nome: 'Serviços',
    });
    chamadas = usar({ 'POST /subunidades': falha(409, 'Já existe.') });
    expect(
      await acaoCadastrarSubunidade(
        inicial,
        form({ tipo: 'regional', codigo: 'n', nome: 'Norte' }),
      ),
    ).toEqual({ ok: false, mensagem: 'Já existe.' });
    expect(await acaoCadastrarSubunidade(inicial, form({}))).toMatchObject({ ok: false });
    expect(chamadas).toHaveLength(1);
  });

  it('tanque por veículo: PUT com a capacidade; vazio volta para a do modelo', async () => {
    const url = `PUT /regras-abastecimento/tanques-veiculos/${VEICULO_ID}`;
    let chamadas = usar({
      [url]: { ...TANQUE_VEICULO, capacidade_veiculo_l: 60, capacidade_efetiva_l: 60 },
    });
    expect(await acaoSalvarTanqueVeiculo(VEICULO_ID, '60')).toEqual({
      ok: true,
      capacidadeEfetivaL: 60,
      capacidadeVeiculoL: 60,
    });
    expect(chamadas[0]).toMatchObject({ metodo: 'PUT', corpo: { capacidade_tanque_l: 60 } });
    expect(revalidatePath).toHaveBeenCalledWith('/configuracoes');
    chamadas = usar({ [url]: TANQUE_VEICULO });
    await acaoSalvarTanqueVeiculo(VEICULO_ID, ' ');
    expect(chamadas[0]!.corpo).toEqual({ capacidade_tanque_l: null });
  });

  it('tanque por veículo: valor fora da faixa, id inválido, erro da API e sem permissão', async () => {
    const chamadas = usar({
      [`PUT /regras-abastecimento/tanques-veiculos/${VEICULO_ID}`]: falha(
        404,
        'Veículo não encontrado.',
      ),
    });
    expect(await acaoSalvarTanqueVeiculo(VEICULO_ID, '5')).toEqual({
      ok: false,
      erro: 'Use de 20 a 500 litros, ou deixe vazio para usar a do modelo.',
    });
    expect(await acaoSalvarTanqueVeiculo('x', '50')).toEqual({
      ok: false,
      erro: 'Veículo inválido.',
    });
    expect(chamadas).toEqual([]);
    expect(await acaoSalvarTanqueVeiculo(VEICULO_ID, '50')).toEqual({
      ok: false,
      erro: 'Veículo não encontrado.',
    });
    obterSessao.mockResolvedValue({ id: 'u2', nome: 'Carla', roles: ['gestor_filial'] });
    expect(await acaoSalvarTanqueVeiculo(VEICULO_ID, '50')).toEqual({
      ok: false,
      erro: 'Seu perfil não altera as configurações.',
    });
  });

  it('checklist: POST da versão nova; 409 avisa para recarregar; 400 traz a mensagem', async () => {
    const url = `POST /checklist-modelos/${MODELO_ID}/versoes`;
    const corpo = {
      versao_base: 3,
      fotos: [{ id: MODELO.fotos[1]!.id, ativo: false }],
      perguntas: [],
    };
    let chamadas = usar({ [url]: { ...MODELO, versao: 4 } });
    expect(await acaoSalvarChecklist(MODELO_ID, corpo)).toEqual({ ok: true, versao: 4 });
    expect(chamadas[0]).toMatchObject({ metodo: 'POST', corpo });
    expect(revalidatePath).toHaveBeenCalledWith('/configuracoes');

    usar({ [url]: falha(409, 'O checklist mudou desde que você abriu. Recarregue a página.') });
    expect(await acaoSalvarChecklist(MODELO_ID, corpo)).toEqual({
      ok: false,
      erro: 'O checklist mudou desde que você abriu. Recarregue a página.',
      mensagens: ['O checklist mudou desde que você abriu. Recarregue a página.'],
      conflito: true,
    });
    usar({ [url]: falha(400, 'Deixe pelo menos uma pergunta ligada.') });
    expect(await acaoSalvarChecklist(MODELO_ID, corpo)).toMatchObject({
      ok: false,
      conflito: false,
      mensagens: ['Deixe pelo menos uma pergunta ligada.'],
    });

    chamadas = usar({ [url]: MODELO });
    expect(await acaoSalvarChecklist(MODELO_ID, { ...corpo, versao_base: 0 })).toMatchObject({
      ok: false,
      erro: 'Não deu para ler as mudanças. Recarregue a página.',
    });
    expect(await acaoSalvarChecklist('x', corpo)).toMatchObject({ ok: false });
    expect(chamadas).toEqual([]);
    obterSessao.mockResolvedValue({ id: 'u2', nome: 'Carla', roles: ['gestor_filial'] });
    expect(await acaoSalvarChecklist(MODELO_ID, corpo)).toMatchObject({
      ok: false,
      erro: 'Seu perfil não altera as configurações.',
    });
  });
});
