import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EstadoContexto, SemVeiculo } from './estado-contexto';

describe('EstadoContexto', () => {
  it('mensagens de cada estado', () => {
    expect(renderToStaticMarkup(<EstadoContexto ctx={{ tipo: 'sem_cadastro' }} />)).toContain(
      'Seu usuário não está ligado a um cadastro de pessoa. Fale com a gestão de frota.',
    );
    expect(renderToStaticMarkup(<EstadoContexto ctx={{ tipo: 'proibido' }} />)).toContain(
      'Seu perfil não pode ver isto.',
    );
    expect(
      renderToStaticMarkup(<EstadoContexto ctx={{ tipo: 'erro', mensagem: 'caiu' }} />),
    ).toContain('caiu');
    expect(renderToStaticMarkup(<EstadoContexto ctx={{ tipo: 'sem_sessao' }} />)).toBe('');
    expect(renderToStaticMarkup(<SemVeiculo />)).toContain(
      'Você não tem veículo vinculado ao seu cadastro.',
    );
  });
});
