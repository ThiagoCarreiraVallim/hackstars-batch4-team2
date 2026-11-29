import { afterEach, describe, expect, it, vi } from 'vitest';
import { configTeste } from '../../__fixtures__/config';
import type { ValidacaoFotosService } from './validacao-fotos.service';
import { ValidacaoFotosWorker } from './validacao-fotos.worker';

function montar(env: Record<string, string> = {}) {
  const processarLote = vi.fn().mockResolvedValue({ processadas: 0 });
  const worker = new ValidacaoFotosWorker(
    { processarLote } as unknown as ValidacaoFotosService,
    configTeste(env),
  );
  return { worker, processarLote };
}

describe('ValidacaoFotosWorker', () => {
  afterEach(() => vi.useRealTimers());

  it('sem VALIDACAO_IA_ATIVA=1 não liga', async () => {
    vi.useFakeTimers();
    const { worker, processarLote } = montar();
    worker.onApplicationBootstrap();
    expect(worker.ligado).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(processarLote).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });

  it('ligado: uma rodada a cada VALIDACAO_IA_INTERVALO_S; para no destroy', async () => {
    vi.useFakeTimers();
    const { worker, processarLote } = montar({
      VALIDACAO_IA_ATIVA: '1',
      VALIDACAO_IA_INTERVALO_S: '2',
    });
    worker.onApplicationBootstrap();
    expect(worker.ligado).toBe(true);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(processarLote).toHaveBeenCalledTimes(3);
    expect(processarLote.mock.calls[0]![0]).toBeInstanceOf(Date);
    await worker.onModuleDestroy();
    expect(worker.ligado).toBe(false);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(processarLote).toHaveBeenCalledTimes(3);
  });

  it('não começa rodada com outra em andamento; erro da rodada não derruba o worker', async () => {
    const { worker, processarLote } = montar();
    let terminar!: () => void;
    processarLote.mockReturnValueOnce(new Promise((r) => (terminar = () => r({ processadas: 1 }))));
    const primeira = worker.rodar();
    void worker.rodar();
    expect(processarLote).toHaveBeenCalledTimes(1);
    terminar();
    await primeira;
    processarLote.mockRejectedValueOnce(new Error('banco fora'));
    await expect(worker.rodar()).resolves.toBeUndefined();
    expect(processarLote).toHaveBeenCalledTimes(2);
  });
});
