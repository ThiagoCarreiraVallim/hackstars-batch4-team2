import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ComprovantesRepositorioFalso } from '../__fixtures__/comprovantes';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { ComprovantesService } from './comprovantes.service';
import { criarComprovanteSchema } from './comprovantes.schema';

describe('ComprovantesService', () => {
  it('grava cupom (PDF ou foto), audita e é idempotente', async () => {
    const repo = new ComprovantesRepositorioFalso();
    const mem = new ArmazenamentoMemoria();
    const registrar = vi.fn().mockResolvedValue(undefined);
    const servico = new ComprovantesService(repo, new EvidenciasService(mem), {
      registrar,
    } as unknown as AuditoriaService);
    const foto = await fotoFalsa('cupom', 'application/pdf');
    const dados = criarComprovanteSchema.parse({
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      observacao: 'nota do posto',
      litros: 40,
      valor: 250,
      foto,
      origem: 'whatsapp',
      idMensagem: 'w3',
    });
    const c = (await servico.registrar(dados, 'servico')) as { id: string };
    expect(c).toMatchObject({ litros: 40, fotoMimetype: 'application/pdf', revisao: 'pendente' });
    expect(mem.objetos.has(`comprovantes/${c.id}/${foto.sha256}.pdf`)).toBe(true);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'comprovante.registrado' }),
    );
    expect(await servico.registrar(dados, 'servico')).toBeInstanceOf(Repetido);

    const semChave = await servico.registrar({ ...dados, idMensagem: undefined, foto: null }, 'x');
    expect(semChave).toMatchObject({ fotoSha256: null });
  });
});
