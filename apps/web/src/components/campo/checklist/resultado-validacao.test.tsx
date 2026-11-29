import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VALIDACAO_53 } from '@/lib/campo/checklist/__fixtures__/validacao';
import { validacaoPendente, validacaoSchema } from '@/lib/campo/checklist/validacao';
import { ResultadoValidacao } from './resultado-validacao';

const rotulos = { frente: 'Frente', traseira: 'Traseira', painel_hodometro: 'Painel' };

describe('ResultadoValidacao (mock da #53)', () => {
  it('badges por foto, motivo da recusada, Refazer foto e card do km divergente', () => {
    const html = renderToStaticMarkup(
      <ResultadoValidacao
        validacao={validacaoSchema.parse(VALIDACAO_53)}
        rotulos={rotulos}
        esgotado={false}
        kmDigitado={18_300}
        kmEscolhido={null}
        onRefazer={() => undefined}
      />,
    );
    expect(html).toContain('Aprovada');
    expect(html).toContain('Recusada');
    expect(html).toContain('Validando…');
    expect(html).toContain('A foto não mostra a traseira do veículo.');
    expect(html.match(/Refazer foto/g)).toHaveLength(1);
    expect(html).toContain('data-slot="skeleton"');
    expect(html).toContain('Km do painel');
    expect(html).toContain('Sugestão IA · revisar');
    expect(html).toContain('Usar 18.420 (lido pela IA)');
    expect(html).toContain('Manter 18.300');
  });

  it('km já escolhido ou perto do digitado: sem card; tempo esgotado sem IA', () => {
    const html = renderToStaticMarkup(
      <ResultadoValidacao
        validacao={validacaoPendente('c1', ['frente'])}
        rotulos={rotulos}
        esgotado
        kmDigitado={18_300}
        kmEscolhido={18_300}
      />,
    );
    expect(html).not.toContain('Km do painel');
    expect(html).toContain('Validação por IA ainda não disponível.');
    expect(html).toContain('A validação continua em segundo plano. Você pode sair desta tela.');
    expect(html).not.toContain('data-slot="skeleton"');
  });
});
