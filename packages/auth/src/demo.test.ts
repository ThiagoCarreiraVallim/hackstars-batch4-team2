import { describe, expect, it } from 'vitest';
import { TELEFONE_DEMO_CONDUTOR, usuarioDemo } from './demo';
import { ROLES } from './rbac';

describe('usuarioDemo', () => {
  it('demo_condutor nasce com o celular do condutor da demo no seed', () => {
    expect(usuarioDemo('condutor', 'senha-demo')).toEqual({
      username: 'demo_condutor',
      password: 'senha-demo',
      name: 'Demo Operacional',
      primaryPhone: TELEFONE_DEMO_CONDUTOR,
    });
    // só dígitos (formato do Logto), com DDI 55 e DDD 66, como o João do seed
    expect(TELEFONE_DEMO_CONDUTOR).toBe('5566999990001');
  });

  it('os outros papéis não têm telefone (o celular é único no Logto)', () => {
    for (const role of ROLES.filter((r) => r !== 'condutor')) {
      const u = usuarioDemo(role, 's');
      expect(u.username).toBe(`demo_${role}`);
      expect(u).not.toHaveProperty('primaryPhone');
    }
  });
});
