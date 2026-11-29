import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NAO_EXISTE, THIAGO, VEICULOS } from '../__fixtures__/cenario';
import { pessoa } from '../__fixtures__/ficha-veiculo';
import { PessoasRepositorioFalso, TELEFONE_EXTRA_THIAGO } from '../__fixtures__/pessoas';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { PessoasService, finalTelefone, paraPessoa } from './pessoas.service';
import { consultaPessoaSchema, novoTelefoneSchema } from './pessoas.schema';

const e164 = (t: string) => consultaPessoaSchema.parse({ telefone: t }).telefone;

describe('PessoasService', () => {
  let repo: PessoasRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: PessoasService;

  beforeEach(() => {
    repo = new PessoasRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new PessoasService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('acha por qualquer telefone, com ou sem o nono dígito, e mascara CPF/CNH', async () => {
    const p = await servico.porTelefone(e164('556699990004'));
    expect(p).toMatchObject({
      id: THIAGO.id,
      telefone: '5566999990004',
      papel: 'condutor',
      cpf: '***.995.350-**',
      cnh: '*******9900',
      cnhValidade: '2030-08-15',
    });
    const pelo2o = await servico.porTelefone(e164(TELEFONE_EXTRA_THIAGO));
    expect(pelo2o).toMatchObject({ id: THIAGO.id, telefone: TELEFONE_EXTRA_THIAGO.slice(1) });
  });

  it('404 para desconhecido ou inativo', async () => {
    await expect(servico.porTelefone('+5511900000000')).rejects.toBeInstanceOf(NotFoundException);
    const inativo = new PessoasService(new PessoasRepositorioFalso([{ ...THIAGO, ativo: false }]), {
      registrar,
    } as unknown as AuditoriaService);
    await expect(inativo.porTelefone(`+${THIAGO.telefone}`)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('paraPessoa nunca devolve CPF/CNH completos', () => {
    const p = paraPessoa(THIAGO);
    expect(JSON.stringify(p)).not.toContain(THIAGO.cpf);
    expect(JSON.stringify(p)).not.toContain(THIAGO.cnh);
    expect(paraPessoa({ ...THIAGO, telefone: null }).telefone).toBeNull();
  });

  it('telefones: lista, adiciona como principal, troca, remove; audita só o final', async () => {
    expect((await servico.telefones(THIAGO.id, SERVICO)).map((t) => t.principal)).toEqual([
      true,
      false,
    ]);
    const novo = await servico.adicionarTelefone(
      THIAGO.id,
      novoTelefoneSchema.parse({ telefone: '(66) 98888-7777', principal: true }),
      'sub-ana',
    );
    expect(novo).toMatchObject({ telefone: '+5566988887777', principal: true });
    expect((await servico.telefones(THIAGO.id, SERVICO)).filter((t) => t.principal)).toHaveLength(
      1,
    );
    const evento = registrar.mock.calls[0]![0];
    expect(evento).toMatchObject({
      acao: 'pessoa.telefone_adicionado',
      dados: { final: '***7777' },
    });
    expect(JSON.stringify(evento)).not.toContain('988887777');

    const antigo = (await servico.telefones(THIAGO.id, SERVICO)).find((t) =>
      t.telefone.endsWith('0004'),
    )!;
    await servico.atualizarTelefone(
      THIAGO.id,
      antigo.id,
      { principal: true, verificado: true },
      'x',
    );
    await expect(servico.removerTelefone(THIAGO.id, antigo.id, 'x')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await servico.removerTelefone(THIAGO.id, novo.id, 'x');
    expect(await servico.telefones(THIAGO.id, SERVICO)).toHaveLength(2);
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ acao: 'pessoa.telefone_removido' }),
    );
  });

  it('404: pessoa ou telefone inexistentes', async () => {
    await expect(servico.telefones(NAO_EXISTE, SERVICO)).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      servico.adicionarTelefone(
        NAO_EXISTE,
        novoTelefoneSchema.parse({ telefone: '66999990000' }),
        'x',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      servico.atualizarTelefone(THIAGO.id, NAO_EXISTE, { verificado: true }, 'x'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.removerTelefone(THIAGO.id, NAO_EXISTE, 'x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('finalTelefone', () => {
    expect(finalTelefone('+5566999990004')).toBe('***0004');
  });

  describe('telefones por quem pede (LGPD e C4)', () => {
    const frota = pessoa('gestao_frota');

    it('token de serviço do agente: número inteiro em E.164, sem auditoria', async () => {
      const lista = await servico.telefones(THIAGO.id, SERVICO);
      expect(lista.map((t) => t.telefone)).toEqual(['+5566999990004', TELEFONE_EXTRA_THIAGO]);
      expect(registrar).not.toHaveBeenCalled();
    });

    it('sessão: mascarado por padrão e 404 fora do escopo C4 (o próprio cadastro passa)', async () => {
      const lista = await servico.telefones(THIAGO.id, frota, {});
      expect(lista.map((t) => t.telefone)).toEqual(['(66) •••••-0004', '(66) •••••-0044']);
      expect(registrar).not.toHaveBeenCalled();
      await expect(
        servico.telefones(THIAGO.id, frota, { filialIds: ['outra'] }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(servico.telefones(NAO_EXISTE, frota, {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
      const proprio: Autenticado = { ...pessoa('condutor'), condutorId: THIAGO.id };
      const meus = await servico.telefones(THIAGO.id, proprio, { filialIds: [] });
      expect(meus[0]!.telefone).toBe('(66) •••••-0004');
    });

    it('sessão com dados_pessoais:ler e revelar: E.164 e audita a leitura', async () => {
      const lista = await servico.telefones(THIAGO.id, frota, {}, true);
      expect(lista[0]!.telefone).toBe('+5566999990004');
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          acao: 'pessoa.dados_pessoais_lidos',
          entidadeId: THIAGO.id,
          dados: { campos: ['telefones'] },
        }),
      );
      // gestor de filial não tem o escopo: pedir não revela
      const filial = pessoa('gestor_filial', { filialId: THIAGO.filialId });
      const g = await servico.telefones(THIAGO.id, filial, { filialIds: [THIAGO.filialId] }, true);
      expect(g[0]!.telefone).toBe('(66) •••••-0004');
    });
  });

  describe('ficha', () => {
    const frota = pessoa('gestao_frota');
    const AGORA = new Date('2026-11-28T15:00:00Z');

    it('mascara CPF, CNH e telefones por padrão e não audita', async () => {
      repo.extrasFicha.set(THIAGO.id, {
        veiculos: [{ id: VEICULOS.polo, placa: 'RQP3E45', principal: true }],
        posseAtual: { veiculoId: VEICULOS.polo, placa: 'RQP3E45', inicio: AGORA },
      });
      const f = await servico.ficha(THIAGO.id, { revelar: false }, frota, {}, AGORA);
      expect(f).toMatchObject({
        cpf: '***.995.350-**',
        cnh: '*******9900',
        cnhValidade: '2030-08-15',
        alertaCnh: { situacao: 'em_dia' },
        dadosVisiveis: false,
        filial: 'Sinop',
        veiculos: [{ placa: 'RQP3E45', principal: true }],
        posseAtual: { placa: 'RQP3E45' },
      });
      expect(f.telefones.map((t) => [t.numero, t.principal])).toEqual([
        ['(66) •••••-0004', true],
        ['(66) •••••-0044', false],
      ]);
      expect(registrar).not.toHaveBeenCalled();
    });

    it('revelar: sem máscara só com dados_pessoais:ler, e audita a leitura', async () => {
      const f = await servico.ficha(THIAGO.id, { revelar: true }, frota, {}, AGORA);
      expect(f).toMatchObject({ cpf: THIAGO.cpf, cnh: THIAGO.cnh, dadosVisiveis: true });
      expect(f.telefones[0]!.numero).toBe('(66) 99999-0004');
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          acao: 'pessoa.dados_pessoais_lidos',
          entidadeId: THIAGO.id,
          atorId: 'sub-gestao_frota',
        }),
      );
      // gestor de filial não tem o escopo: pedir não adianta
      const filial = pessoa('gestor_filial', { filialId: THIAGO.filialId });
      const g = await servico.ficha(THIAGO.id, { revelar: true }, filial, {}, AGORA);
      expect(g).toMatchObject({ cpf: '***.995.350-**', dadosVisiveis: false });
    });

    it('C4: fora da área ou inexistente = 404', async () => {
      await expect(
        servico.ficha(THIAGO.id, { revelar: false }, frota, { filialIds: ['outra'] }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(servico.ficha(NAO_EXISTE, { revelar: false }, frota, {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
      const dentro = await servico.ficha(THIAGO.id, { revelar: false }, frota, {
        filialIds: [THIAGO.filialId],
      });
      expect(dentro.id).toBe(THIAGO.id);
    });
  });
});
