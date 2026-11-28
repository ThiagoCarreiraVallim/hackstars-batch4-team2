import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { KmRegistrosRepositorioFalso } from '../__fixtures__/km';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { KmRegistrosService } from './km-registros.service';
import { criarRegistroKmSchema } from './km-registros.schema';

describe('KmRegistrosService', () => {
  let repo: KmRegistrosRepositorioFalso;
  let mem: ArmazenamentoMemoria;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: KmRegistrosService;

  beforeEach(() => {
    repo = new KmRegistrosRepositorioFalso();
    mem = new ArmazenamentoMemoria();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new KmRegistrosService(repo, new EvidenciasService(mem), {
      registrar,
    } as unknown as AuditoriaService);
  });

  it('texto: grava e audita; repetir a id_mensagem devolve Repetido', async () => {
    const dados = criarRegistroKmSchema.parse({
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      km: 18_300,
      origem: 'whatsapp',
      idMensagem: 'w1',
    });
    const r = await servico.registrar(dados, 'servico');
    expect(r).toMatchObject({ km: 18_300, fonte: 'texto', revisao: 'pendente' });
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'km.registrado' }));
    expect(await servico.registrar(dados, 'servico')).toBeInstanceOf(Repetido);
  });

  it('com foto: guarda no storage e a fonte vira foto', async () => {
    const foto = await fotoFalsa('painel');
    const r = (await servico.registrar(
      criarRegistroKmSchema.parse({
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        km: 18_400,
        foto,
      }),
      'servico',
    )) as { id: string; fonte: string; fotoSha256: string };
    expect(r.fonte).toBe('foto');
    expect(r.fotoSha256).toBe(foto.sha256);
    expect(mem.objetos.has(`km/${r.id}/${foto.sha256}.jpg`)).toBe(true);
  });
});
