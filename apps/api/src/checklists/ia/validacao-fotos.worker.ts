// Worker da validação das fotos: a cada VALIDACAO_IA_INTERVALO_S segundos chama
// processarLote. Só liga com VALIDACAO_IA_ATIVA=1. Uma rodada não começa antes da anterior
// acabar; com várias instâncias, o FOR UPDATE SKIP LOCKED separa as fotos.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Config } from '../../config/config';
import { CONFIG } from '../../core/tokens';
import { ValidacaoFotosService } from './validacao-fotos.service';

@Injectable()
export class ValidacaoFotosWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(ValidacaoFotosWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private rodada: Promise<void> | null = null;

  constructor(
    private readonly validacao: ValidacaoFotosService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  get ligado() {
    return this.timer != null;
  }

  onApplicationBootstrap() {
    if (!this.config.VALIDACAO_IA_ATIVA) return;
    this.timer = setInterval(() => void this.rodar(), this.config.VALIDACAO_IA_INTERVALO_S * 1000);
    this.timer.unref?.();
    this.log.log(`validação das fotos ligada (a cada ${this.config.VALIDACAO_IA_INTERVALO_S} s)`);
  }

  /** Uma rodada; se a anterior ainda roda, não faz nada. */
  rodar(): Promise<void> {
    this.rodada ??= this.validacao
      .processarLote(new Date())
      .then(() => undefined)
      .catch((erro: Error) => this.log.error(`rodada da validação falhou (${erro.name})`))
      .finally(() => {
        this.rodada = null;
      });
    return this.rodada;
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.rodada;
  }
}
