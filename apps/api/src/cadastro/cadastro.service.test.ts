import { UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { FILIAL_A, FILIAL_B } from '../__fixtures__/acessos';
import {
  CadastroRepositorioFalso,
  pessoaCadastro,
  veiculoCadastro,
} from '../__fixtures__/cadastro';
import type { AcessosService } from '../acessos/acessos.service';
import type { Armazenamento } from '../armazenamento/armazenamento';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import {
  AVISO_PAPEL,
  AVISO_SEM_ACESSO,
  CadastroService,
  frotaDe,
  textoDoRegistro,
} from './cadastro.service';
import {
  MSG_SETOR_DO_GESTOR,
  criarPessoaSchema,
  criarVeiculoCadastroSchema,
} from './cadastro.schema';
import type { SetoresDoGestor } from './setores.port';

const JOAO = 'c0000000-0000-4000-8000-000000000001';
const MARIA = 'c0000000-0000-4000-8000-000000000002';
const SETOR = 'a0000000-0000-4000-8000-000000000001';
const SETOR_2 = 'a0000000-0000-4000-8000-000000000002';
const VEICULO = 'd0000000-0000-4000-8000-000000000001';
const AGORA = new Date('2026-11-29T12:00:00Z');

const frota: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'logto-ana',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
  escopos: ['veiculos:editar', 'dados_pessoais:ler'],
};
const frotaSemDados: Autenticado = { ...frota, escopos: ['veiculos:editar'] };
const gestor: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'logto-carla',
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  escopos: ['veiculos:ler', 'acessos:resetar'],
  filialId: FILIAL_A,
};
const condutor: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'logto-joao',
  papel: 'condutor',
  papeis: ['condutor'],
  escopos: ['veiculos:ler'],
  condutorId: JOAO,
};

function montar() {
  const repo = new CadastroRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const acessos = {
    criarAcesso: vi.fn().mockResolvedValue({
      senhaTemporaria: '482913',
      logtoId: 'logto-1',
      telefones: ['(65) •••••-0001'],
    }),
    trocarPapel: vi.fn().mockResolvedValue(true),
  };
  const setores = {
    validar: vi.fn().mockResolvedValue(undefined),
    definir: vi.fn().mockResolvedValue(undefined),
  };
  const armazenamento = { ler: vi.fn().mockResolvedValue(Buffer.from('%PDF')) };
  const servico = new CadastroService(
    repo,
    acessos as unknown as AcessosService,
    setores as unknown as SetoresDoGestor,
    auditoria as unknown as AuditoriaService,
    armazenamento as unknown as Armazenamento,
  );
  repo.pessoas.push(
    pessoaCadastro({ id: JOAO, nome: 'João Simulado', telefones: ['+5565999990001'] }),
    pessoaCadastro({
      id: MARIA,
      nome: 'Maria Simulada',
      filialId: FILIAL_B,
      telefones: [],
      cnhValidade: new Date('2026-01-31T00:00:00Z'),
    }),
  );
  repo.veiculos.push(veiculoCadastro({ id: VEICULO, placa: 'ABC1D23' }));
  return { repo, auditoria, acessos, setores, armazenamento, servico };
}

const novaPessoa = (extra: Record<string, unknown> = {}) =>
  criarPessoaSchema.parse({
    nome: 'Rita Simulada',
    papel: 'condutor',
    filialId: FILIAL_A,
    celulares: '(65) 98888-0002; 65 97777-0003',
    cnhValidade: '03/2028',
    veiculoId: VEICULO,
    ...extra,
  });

describe('CadastroService.criarPessoa', () => {
  it('condutor com 2 celulares, CNH, veículo e cota padrão; senha só na resposta', async () => {
    const { servico, repo, auditoria, acessos } = montar();
    const r = await servico.criarPessoa(novaPessoa(), frota, AGORA);
    expect(r).toMatchObject({ nome: 'Rita Simulada', senhaTemporaria: '482913' });
    const criada = repo.pessoas.at(-1)!;
    expect(criada).toMatchObject({
      telefones: ['+5565988880002', '+5565977770003'],
      cnhValidade: new Date('2028-03-31T00:00:00Z'),
      cotaLitrosMes: 120,
    });
    expect(repo.veiculos[0]!.condutorId).toBe(criada.id);
    expect(acessos.criarAcesso).toHaveBeenCalledWith(criada.id, frota);
    const evento = auditoria.registrar.mock.calls[0]![0];
    expect(evento).toMatchObject({ acao: 'pessoa.cadastrada', dados: { celulares: 2 } });
    expect(JSON.stringify(evento)).not.toMatch(/9888|482913/);
  });

  it('celular já usado: 409 com o nome só para quem vê dados pessoais', async () => {
    const { servico } = montar();
    const dado = novaPessoa({ celulares: '65 99999-0001' });
    await expect(servico.criarPessoa(dado, frota, AGORA)).rejects.toMatchObject({
      status: 409,
      message: 'O celular (65) •••••-0001 já é de João Simulado.',
    });
    await expect(servico.criarPessoa(dado, frotaSemDados, AGORA)).rejects.toMatchObject({
      message: 'O celular (65) •••••-0001 já é de outra pessoa.',
    });
  });

  it('gestor de filial: valida antes, grava os setores no usuário criado pelo acesso', async () => {
    const { servico, setores, repo, acessos } = montar();
    acessos.criarAcesso.mockImplementationOnce(async (pessoaId: string) => {
      // criarAcesso sincroniza a linha em `usuarios`
      repo.pessoas.find((p) => p.id === pessoaId)!.usuarioId = 'u-rita';
      return { senhaTemporaria: '482913', logtoId: 'logto-1', telefones: [] };
    });
    await servico.criarPessoa(
      novaPessoa({ papel: 'gestor_filial', setorIds: [SETOR, SETOR_2, SETOR], veiculoId: null }),
      frota,
      AGORA,
    );
    const criada = repo.pessoas.at(-1)!;
    expect(criada.setorId).toBeNull();
    expect(setores.validar).toHaveBeenCalledWith([SETOR, SETOR_2]);
    expect(setores.definir).toHaveBeenCalledWith(
      { pessoaId: criada.id, usuarioId: 'u-rita' },
      [SETOR, SETOR_2],
      'logto-ana',
    );
  });

  it('gestor com setor inválido: 422 antes de criar a pessoa', async () => {
    const { servico, setores, repo } = montar();
    const antes = repo.pessoas.length;
    setores.validar.mockRejectedValueOnce(
      new UnprocessableEntityException('Setor não encontrado.'),
    );
    await expect(
      servico.criarPessoa(
        novaPessoa({ papel: 'gestor_filial', setorIds: [SETOR], veiculoId: null }),
        frota,
        AGORA,
      ),
    ).rejects.toMatchObject({ status: 422 });
    expect(repo.pessoas).toHaveLength(antes);
    expect(setores.definir).not.toHaveBeenCalled();
  });

  it('Logto fora do ar: pessoa fica criada, sem senha e com aviso', async () => {
    const { servico, acessos, repo } = montar();
    acessos.criarAcesso.mockRejectedValueOnce(new Error('503'));
    const r = await servico.criarPessoa(novaPessoa(), frota, AGORA);
    expect(r).toMatchObject({ senhaTemporaria: null, aviso: AVISO_SEM_ACESSO });
    expect(repo.pessoas).toHaveLength(3);
  });

  it('gestor de filial cadastra só condutor da própria filial; condutor não cadastra', async () => {
    const { servico } = montar();
    await expect(
      servico.criarPessoa(novaPessoa({ filialId: FILIAL_B }), gestor, AGORA),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      servico.criarPessoa(novaPessoa({ papel: 'diretoria' }), gestor, AGORA),
    ).rejects.toMatchObject({ status: 403 });
    await expect(servico.criarPessoa(novaPessoa(), condutor, AGORA)).rejects.toMatchObject({
      status: 403,
    });
    await expect(servico.criarPessoa(novaPessoa(), gestor, AGORA)).resolves.toBeTruthy();
  });
});

describe('CadastroService.corrigirPessoa', () => {
  it('grava cadastro.corrigido com antes e depois, telefone só mascarado', async () => {
    const { servico, auditoria, acessos } = montar();
    const r = await servico.corrigirPessoa(
      JOAO,
      { nome: 'João Corrigido', papel: 'diretoria', celulares: ['+5565911112222'] },
      frota,
      AGORA,
    );
    expect(r).toMatchObject({ nome: 'João Corrigido', nivel: 'Diretoria' });
    expect(acessos.trocarPapel).toHaveBeenCalledWith(JOAO, 'diretoria');
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({
      acao: 'cadastro.corrigido',
      entidade: 'condutor',
      entidadeId: JOAO,
      dados: {
        campos: {
          nome: { antes: 'João Simulado', depois: 'João Corrigido' },
          papel: { antes: 'condutor', depois: 'diretoria' },
          celulares: { antes: ['(65) •••••-0001'], depois: ['(65) •••••-2222'] },
        },
      },
    });
    expect(JSON.stringify(evento)).not.toMatch(/99999|1111/);
  });

  it('nível não mudou no Logto: aviso', async () => {
    const { servico, acessos } = montar();
    acessos.trocarPapel.mockRejectedValueOnce(new Error('502'));
    const r = await servico.corrigirPessoa(JOAO, { papel: 'gestao_frota' }, frota, AGORA);
    expect(r).toMatchObject({ aviso: AVISO_PAPEL });
  });

  it('virar gestor: setores pela porta; celular de outra pessoa: 409; inexistente: 404', async () => {
    const { servico, setores } = montar();
    await expect(
      servico.corrigirPessoa(MARIA, { papel: 'gestor_filial' }, frota, AGORA),
    ).rejects.toMatchObject({ status: 422, message: MSG_SETOR_DO_GESTOR });
    await servico.corrigirPessoa(
      MARIA,
      { papel: 'gestor_filial', setorIds: [SETOR_2] },
      frota,
      AGORA,
    );
    expect(setores.validar).toHaveBeenCalledWith([SETOR_2]);
    expect(setores.definir).toHaveBeenCalledWith(
      { pessoaId: MARIA, usuarioId: null },
      [SETOR_2],
      'logto-ana',
    );
    await expect(
      servico.corrigirPessoa(MARIA, { celulares: ['+5565999990001'] }, frota, AGORA),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      servico.corrigirPessoa('c0000000-0000-4000-8000-000000000099', { nome: 'X' }, frota, AGORA),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('CadastroService.listarPessoas e resumo', () => {
  it('lista com pendências, celular mascarado e CNH em mm/aaaa', async () => {
    const { servico } = montar();
    const r = await servico.listarPessoas({ pagina: 1, porPagina: 25 }, frota, AGORA);
    expect(r.pendencias).toEqual({ semCelular: 1, cnhVencida: 1, comPendencia: 1 });
    expect(r.itens[1]).toMatchObject({
      nome: 'Maria Simulada',
      celulares: [],
      semCelular: true,
      cnhValidade: '01/2026',
      cnhVencida: true,
      nivel: 'Operação',
    });
    expect(r.itens[0]!.celulares).toEqual(['(65) •••••-0001']);
    expect(JSON.stringify(r)).not.toContain('99999');
  });

  it('gestor de filial fica restrito à filial dele', async () => {
    const { servico, repo } = montar();
    const r = await servico.listarPessoas({ pagina: 2, porPagina: 10 }, gestor, AGORA);
    expect(repo.filtrosPessoas[0]).toMatchObject({ filialIds: [FILIAL_A], offset: 10 });
    expect(r.pagina).toBe(2);
  });

  it('resumo da base importada com o percentual sem celular', async () => {
    const { servico, repo } = montar();
    repo.base = { total: 10, ativos: 8, ativosSemCelular: 2, ativosCnhVencida: 1, unidades: 3 };
    expect(await servico.resumo(frota, AGORA)).toEqual({
      condutoresTotal: 10,
      ativos: 8,
      inativos: 2,
      ativosSemCelular: 2,
      ativosSemCelularPct: 25,
      ativosCnhVencida: 1,
      unidades: 3,
      atualizadoEm: '2026-11-28T12:00:00.000Z',
    });
    await expect(servico.resumo(condutor)).rejects.toMatchObject({ status: 403 });
  });
});

describe('CadastroService veículos', () => {
  const novo = (extra: Record<string, unknown> = {}) =>
    criarVeiculoCadastroSchema.parse({
      placa: 'abc1234',
      marca: 'Fiat',
      modelo: 'Strada',
      combustivel: 'flex',
      capacidadeTanqueL: 55,
      filialId: FILIAL_A,
      cotaLitrosMes: 200,
      crlvDisponivel: true,
      crlvValidade: '10/2027',
      ...extra,
    });

  it('cadastra com placa normalizada, cota e CRLV; placa repetida (outro formato) dá 409', async () => {
    const { servico, auditoria } = montar();
    const v = await servico.criarVeiculo(novo(), frota, AGORA);
    expect(v).toMatchObject({
      placa: 'ABC1234',
      cotaLitrosMes: 200,
      crlvDisponivel: true,
      crlvValidade: '10/2027',
      frota: 'propria',
    });
    expect(auditoria.registrar.mock.calls[0]![0]).toMatchObject({ acao: 'veiculo.cadastrado' });
    // ABC1C34 é a mesma placa de ABC1234 no Mercosul
    await expect(
      servico.criarVeiculo(novo({ placa: 'ABC-1C34' }), frota, AGORA),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Esta placa já está cadastrada.',
    });
  });

  it('correção grava cadastro.corrigido; troca de frota vira contrato novo', async () => {
    const { servico, repo, auditoria } = montar();
    const r = await servico.corrigirVeiculo(
      VEICULO,
      {
        contrato: 'localiza',
        kmAtual: 1500,
        crlvDisponivel: true,
        crlvValidade: new Date('2027-05-31'),
      },
      frota,
      AGORA,
    );
    expect(r).toMatchObject({ frota: 'locada', kmAtual: 1500, crlvValidade: '05/2027' });
    expect(repo.veiculos[0]!.contrato).toBe('localiza');
    expect(auditoria.registrar.mock.calls.at(-1)![0]).toMatchObject({
      acao: 'cadastro.corrigido',
      entidade: 'veiculo',
      dados: { campos: { kmAtual: { antes: 1000, depois: 1500 } } },
    });
  });

  it('correção: placa de outro veículo 409; CRLV liberado sem validade 400; inexistente 404', async () => {
    const { servico, repo } = montar();
    repo.veiculos.push(
      veiculoCadastro({ id: 'd0000000-0000-4000-8000-000000000002', placa: 'XYZ9A87' }),
    );
    await expect(
      servico.corrigirVeiculo(VEICULO, { placa: 'XYZ9A87' }, frota),
    ).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      servico.corrigirVeiculo(VEICULO, { crlvDisponivel: true }, frota),
    ).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      servico.corrigirVeiculo('d0000000-0000-4000-8000-000000000099', { kmAtual: 1 }, frota),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('lista paginada e frota pelo vínculo do Prime quando não há contrato', async () => {
    const { servico } = montar();
    const r = await servico.listarVeiculos({ pagina: 1, porPagina: 25 }, frota);
    expect(r).toMatchObject({ total: 1, itens: [{ placa: 'ABC1D23' }] });
    expect(frotaDe({ contrato: null, vinculoPrime: 'locado' })).toBe('locada');
    expect(frotaDe({ contrato: null, vinculoPrime: null })).toBe('propria');
  });
});

describe('CadastroService.arquivoCrlv', () => {
  it('gestão de frota baixa e grava veiculo.crlv_baixado', async () => {
    const { servico, repo, auditoria } = montar();
    repo.crlvs.set(VEICULO, { url: 'docs/crlv.pdf', mimetype: 'application/pdf' });
    const r = await servico.arquivoCrlv(VEICULO, frota);
    expect(r).toMatchObject({ mimetype: 'application/pdf', nome: 'CRLV-ABC1D23.pdf' });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'veiculo.crlv_baixado', entidadeId: VEICULO }),
    );
  });

  it('condutor só baixa o CRLV liberado do próprio veículo', async () => {
    const { servico, repo } = montar();
    repo.crlvs.set(VEICULO, { url: 'docs/crlv.pdf', mimetype: null });
    await expect(servico.arquivoCrlv(VEICULO, condutor)).rejects.toMatchObject({ status: 403 });
    Object.assign(repo.veiculos[0]!, { condutorId: JOAO, crlvDisponivel: true });
    await expect(servico.arquivoCrlv(VEICULO, condutor)).resolves.toMatchObject({
      mimetype: 'application/pdf',
    });
  });

  it('sem arquivo ou veículo: 404', async () => {
    const { servico } = montar();
    await expect(servico.arquivoCrlv(VEICULO, frota)).rejects.toMatchObject({ status: 404 });
    await expect(
      servico.arquivoCrlv('d0000000-0000-4000-8000-000000000099', frota),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('registro de acessos e mudanças', () => {
  const base = {
    ocorridoEm: AGORA,
    entidade: 'condutor',
    ator: 'Ana',
    pessoa: 'Maria',
    placa: null,
    dados: null,
  };

  it('monta as frases sem dado pessoal', async () => {
    expect(
      textoDoRegistro({ ...base, acao: 'pessoa.cadastrada', dados: { papel: 'condutor' } }),
    ).toBe('Cadastro de Maria (Operação) por Ana');
    expect(textoDoRegistro({ ...base, acao: 'acesso.senha_resetada' })).toBe(
      'Senha de Maria resetada por Ana',
    );
    expect(textoDoRegistro({ ...base, acao: 'acesso.criado', ator: null })).toBe(
      'Acesso de Maria criado por sistema',
    );
    expect(textoDoRegistro({ ...base, acao: 'cadastro.corrigido' })).toBe(
      'Cadastro de Maria corrigido por Ana',
    );
    const veic = { ...base, entidade: 'veiculo', placa: 'ABC1D23', pessoa: null };
    expect(textoDoRegistro({ ...veic, acao: 'veiculo.cadastrado' })).toBe(
      'Veículo ABC1D23 cadastrado por Ana',
    );
    expect(textoDoRegistro({ ...veic, acao: 'cadastro.corrigido' })).toBe(
      'Veículo ABC1D23 corrigido por Ana',
    );
    expect(textoDoRegistro({ ...veic, acao: 'veiculo.crlv_baixado' })).toBe(
      'CRLV do ABC1D23 baixado por Ana',
    );
    expect(textoDoRegistro({ ...veic, acao: 'outra.coisa' })).toBe('outra.coisa por Ana');
  });

  it('devolve data ISO e texto', async () => {
    const { servico, repo } = montar();
    repo.eventos.push({ ...base, acao: 'acesso.senha_resetada' });
    expect(await servico.registro(8)).toEqual([
      { ocorridoEm: AGORA.toISOString(), texto: 'Senha de Maria resetada por Ana' },
    ]);
  });
});
