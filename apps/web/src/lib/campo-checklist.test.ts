import { describe, expect, it } from 'vitest';
import { acoes, lerPasso } from './campo-checklist';

describe('fluxo do checklist', () => {
  it('padrão abre na foto 1 tremida; valores inválidos caem no padrão', () => {
    expect(lerPasso({})).toEqual({
      passo: 1,
      total: 8,
      estado: 'tremida',
      marcadas: 0,
      refeitas: 0,
    });
    expect(lerPasso({ passo: '99', estado: 'x', marcadas: '-1' })).toMatchObject({
      passo: 1,
      estado: 'tremida',
      marcadas: 0,
    });
    expect(lerPasso({ passo: '3', estado: 'boa', marcadas: '1', refeitas: '2' })).toEqual({
      passo: 3,
      total: 8,
      estado: 'boa',
      marcadas: 1,
      refeitas: 2,
    });
  });

  it('tirar de novo conta refeita; seguir avança; marcada soma', () => {
    const a = acoes(lerPasso({ passo: '2', estado: 'tremida' }));
    expect(a.tirarDeNovo).toBe('/campo/checklist?passo=2&estado=captura&marcadas=0&refeitas=1');
    expect(a.tirarFoto).toBe('/campo/checklist?passo=2&estado=boa&marcadas=0&refeitas=0');
    expect(a.usarESeguir).toBe('/campo/checklist?passo=3&estado=captura&marcadas=0&refeitas=0');
    expect(a.usarMarcada).toContain('marcadas=1');
    expect(a.voltar).toContain('passo=1');
    expect(acoes(lerPasso({})).voltar).toBeNull();
  });

  it('na última foto vai para a conclusão', () => {
    const a = acoes(lerPasso({ passo: '8', estado: 'boa', refeitas: '1' }));
    expect(a.usarESeguir).toBe('/campo/checklist/concluir?marcadas=0&refeitas=1');
    expect(a.usarMarcada).toBe('/campo/checklist/concluir?marcadas=1&refeitas=1');
  });
});
