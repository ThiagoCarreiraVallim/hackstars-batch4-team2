import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../usuarios/api';
import { IDS, VEICULOS_JSON, emprestimo } from './__fixtures__/emprestimos';
import { carregarPagina } from './pagina';
import { chaveEquipe } from './tela';

const escopo = (departamentos: { id: string; nome: string }[]) => ({
  empresaIds: null,
  filialIds: [IDS.sinop],
  departamentoIds: departamentos.map((d) => d.id),
  filiais: [],
  departamentos,
});

function apis() {
  return {
    api: {
      listar: vi.fn().mockResolvedValue([
        emprestimo(),
        emprestimo({
          id: 'e2',
          situacao: 'saida_pendente',
          acoes_permitidas: ['designar_saida'],
        }),
      ]),
      disponiveis: vi.fn().mockResolvedValue(VEICULOS_JSON),
      equipe: vi.fn().mockResolvedValue([{ id: IDS.carlos, nome: 'Carlos' }]),
    },
    deptos: {
      meuEscopo: vi.fn().mockResolvedValue(escopo([{ id: IDS.servicos, nome: 'Serviços' }])),
    },
  };
}

describe('carregarPagina', () => {
  it('gestor de filial: formulário com os setores dele e as equipes', async () => {
    const { api, deptos } = apis();
    const r = await carregarPagina(['gestor_filial'], api, deptos);
    if (!r.ok) throw new Error(r.erro);
    expect(r.dados.titulo).toBe('Empréstimos do Serviços');
    expect(r.dados.pendentes).toEqual([]);
    expect(api.disponiveis).toHaveBeenCalledWith(IDS.servicos);
    expect(r.dados.pedido).toMatchObject({
      setores: [{ id: IDS.servicos, nome: 'Serviços' }],
      equipes: { [IDS.servicos]: [{ id: IDS.carlos, nome: 'Carlos' }] },
    });
    expect(api.equipe).toHaveBeenCalledWith(IDS.servicos, IDS.sinop);
    expect(Object.keys(r.dados.equipes)).toEqual([chaveEquipe(IDS.sinop, IDS.comercial)]);
  });

  it('Gestor de Frota: pedidos para autorizar e formulário (#127); erro da API vira mensagem', async () => {
    const { api, deptos } = apis();
    const r = await carregarPagina(['gestao_frota'], api, deptos);
    if (!r.ok) throw new Error(r.erro);
    expect(r.dados.pedido).not.toBeNull();
    expect(r.dados.titulo).toBe('Todos os empréstimos');
    expect(r.dados.pendentes.map((e) => e.codigo)).toEqual(['EMP-0001']);
    expect(deptos.meuEscopo).toHaveBeenCalled();

    const multi = apis();
    multi.deptos.meuEscopo.mockResolvedValue(
      escopo([
        { id: 'a', nome: 'A' },
        { id: 'b', nome: 'B' },
      ]),
    );
    await carregarPagina(['gestor_filial'], multi.api, multi.deptos);
    expect(multi.api.disponiveis).toHaveBeenCalledWith(undefined);

    api.listar.mockRejectedValueOnce(new ApiError(403, 'Seu perfil não acompanha empréstimos.'));
    expect(await carregarPagina(['diretoria'], api, deptos)).toEqual({
      ok: false,
      erro: 'Seu perfil não acompanha empréstimos.',
    });
    api.listar.mockRejectedValueOnce(new Error('x'));
    expect(await carregarPagina(['diretoria'], api, deptos)).toEqual({
      ok: false,
      erro: 'Não foi possível carregar os empréstimos.',
    });
  });
});
