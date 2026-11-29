import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../../__fixtures__/modulo';
import { AvisoFoto } from './aviso-foto';
import { ChecklistsIaModule } from './checklists-ia.module';
import { ClienteVisao, RekognitionVisao } from './cliente-visao';
import {
  ValidacaoFotosRepositorio,
  ValidacaoFotosRepositorioDrizzle,
} from './validacao-fotos.repositorio';
import { ValidacaoFotosService } from './validacao-fotos.service';
import { ValidacaoFotosWorker } from './validacao-fotos.worker';
import {
  PreValidacaoRepositorio,
  PreValidacaoRepositorioDrizzle,
} from './pre-validacao.repositorio';
import { PreValidacaoService } from './pre-validacao.service';

describe('ChecklistsIaModule', () => {
  it('liga Drizzle, Rekognition e o aviso; sem VALIDACAO_IA_ATIVA o worker fica parado', async () => {
    const modulo = await compilarModulo(ChecklistsIaModule);
    await modulo.init();
    expect(modulo.get(ValidacaoFotosRepositorio)).toBeInstanceOf(ValidacaoFotosRepositorioDrizzle);
    expect(modulo.get(ClienteVisao)).toBeInstanceOf(RekognitionVisao);
    expect(modulo.get(AvisoFoto)).toBeInstanceOf(AvisoFoto);
    expect(modulo.get(ValidacaoFotosService)).toBeInstanceOf(ValidacaoFotosService);
    expect(modulo.get(ValidacaoFotosWorker).ligado).toBe(false);
    expect(modulo.get(PreValidacaoRepositorio)).toBeInstanceOf(PreValidacaoRepositorioDrizzle);
    expect(modulo.get(PreValidacaoService)).toBeInstanceOf(PreValidacaoService);
    await modulo.close();
  });
});
