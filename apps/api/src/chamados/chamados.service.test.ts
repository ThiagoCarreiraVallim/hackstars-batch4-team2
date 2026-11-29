import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChamadosRepositorioFalso } from '../__fixtures__/chamados';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { ChamadosService, MSG_CHAMADO_WHATSAPP_SEM_FOTO } from './chamados.service';
import { criarChamadoSchema, filtrosChamadosSchema } from './chamados.schema';

describe('ChamadosService', () => {
  let repo: ChamadosRepositorioFalso;
  let mem: ArmazenamentoMemoria;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: ChamadosService;

  beforeEach(() => {
    repo = new ChamadosRepositorioFalso();
    mem = new ArmazenamentoMemoria();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new ChamadosService(repo, new EvidenciasService(mem), {
      registrar,
    } as unknown as AuditoriaService);
  });

  it('abre com foto no storage, audita sem a descrição e é idempotente', async () => {
    const foto = await fotoFalsa('pneu');
    const dados = criarChamadoSchema.parse({
      veiculoId: VEICULOS.polo,
      abertoPor: PESSOAS.thiago,
      categoria: 'pneus',
      descricao: 'pneu furado na BR-163',
      foto,
      origem: 'whatsapp',
      idMensagem: 'w1',
    });
    const c = (await servico.abrir(dados, 'servico')) as { id: string; temFoto: boolean };
    expect(c).toMatchObject({ temFoto: true, fotoSha256: foto.sha256, canal: 'whatsapp' });
    expect([...mem.objetos.keys()]).toEqual([`chamados/${c.id}/${foto.sha256}.jpg`]);
    const evento = registrar.mock.calls[0]![0];
    expect(evento).toMatchObject({ acao: 'chamado.aberto', entidadeId: c.id });
    expect(JSON.stringify(evento)).not.toContain('BR-163');

    expect(await servico.abrir(dados, 'servico')).toBeInstanceOf(Repetido);
    expect(repo.linhas).toHaveLength(1);
  });

  it('origem whatsapp sem foto é 400 e não grava nem audita; web sem foto segue', async () => {
    const base = {
      veiculoId: VEICULOS.polo,
      abertoPor: PESSOAS.thiago,
      categoria: 'funilaria',
      descricao: 'amassado na porta',
    };
    const whatsapp = criarChamadoSchema.parse({ ...base, origem: 'whatsapp', idMensagem: 'w9' });
    const erro = await servico.abrir(whatsapp, 'servico').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(BadRequestException);
    expect((erro as BadRequestException).message).toBe(MSG_CHAMADO_WHATSAPP_SEM_FOTO);
    expect(repo.linhas).toHaveLength(0);
    expect(registrar).not.toHaveBeenCalled();

    const web = criarChamadoSchema.parse({ ...base, origem: 'web' });
    expect(await servico.abrir(web, 'sub-1')).toMatchObject({ canal: 'web', temFoto: false });
  });

  it('sem id_mensagem (web) sempre cria; lista por quem abriu', async () => {
    const dados = criarChamadoSchema.parse({
      abertoPor: PESSOAS.thiago,
      categoria: 'outro',
      descricao: 'barulho',
    });
    await servico.abrir(dados, 'sub-1');
    await servico.abrir(dados, 'sub-1');
    expect(
      await servico.listar(filtrosChamadosSchema.parse({ abertoPor: PESSOAS.thiago })),
    ).toHaveLength(2);
    expect(repo.linhas[0]).toMatchObject({ canal: 'web', temFoto: false });
  });
});
