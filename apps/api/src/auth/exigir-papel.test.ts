import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { exigirPapel } from './exigir-papel';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from './usuario-atual';

const pessoa = (papeis: string[]): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-x',
  papeis,
});

describe('exigirPapel', () => {
  it('passa com o papel e na sessão de desenvolvimento', () => {
    expect(() => exigirPapel(pessoa(['gestao_frota']), 'gestao_frota', 'não')).not.toThrow();
    expect(() => exigirPapel(DESENVOLVIMENTO, 'gestao_frota', 'não')).not.toThrow();
  });

  it('403 sem o papel ou com token de serviço', () => {
    expect(() => exigirPapel(pessoa(['gestor_filial']), 'gestao_frota', 'não')).toThrow(
      ForbiddenException,
    );
    expect(() => exigirPapel(SERVICO, 'gestao_frota', 'não')).toThrow(ForbiddenException);
  });
});
