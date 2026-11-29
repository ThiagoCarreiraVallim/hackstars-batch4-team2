import { describe, expect, it } from 'vitest';
import {
  exemptionReason,
  findMissingTests,
  isSubjectToRule,
  testCandidates,
} from './check-tests-lib.mjs';

describe('isSubjectToRule', () => {
  it('aplica-se a .ts/.tsx em apps/*/src e packages/*/src', () => {
    expect(isSubjectToRule('packages/domain/src/regras/x.ts')).toBe(true);
    expect(isSubjectToRule('apps/web/src/components/card.tsx')).toBe(true);
  });

  it('ignora testes, arquivos fora de src e outras extensões', () => {
    expect(isSubjectToRule('packages/domain/src/x.test.ts')).toBe(false);
    expect(isSubjectToRule('packages/domain/vitest.config.ts')).toBe(false);
    expect(isSubjectToRule('infra/logto/bootstrap.ts')).toBe(false);
    expect(isSubjectToRule('packages/integrations/src/csv/__fixtures__/a.csv')).toBe(false);
  });
});

describe('exemptionReason', () => {
  it.each([
    'packages/domain/src/index.ts',
    'packages/ui/src/types.d.ts',
    'apps/web/src/app/conta/page.tsx',
    'apps/web/src/app/layout.tsx',
    'apps/web/src/app/callback/route.ts',
    'packages/db/src/schema.ts',
    'packages/domain/src/schemas/frota.ts',
    'packages/integrations/src/prime/prime.schema.ts',
    'packages/db/src/seed.cli.ts',
    'apps/web/src/env.config.ts',
    'packages/ui/src/components/ui/sidebar.tsx',
  ])('isenta %s', (file) => {
    expect(exemptionReason(file)).not.toBeNull();
  });

  it('não isenta código comum', () => {
    expect(exemptionReason('packages/domain/src/regras/lgpd.ts')).toBeNull();
    expect(exemptionReason('apps/web/src/lib/pager.tsx')).toBeNull();
    // só o código gerado pelo shadcn; componentes próprios do ui precisam de teste
    expect(exemptionReason('packages/ui/src/dashboard/kpi-card.tsx')).toBeNull();
    expect(exemptionReason('apps/web/src/components/ui/x.tsx')).toBeNull();
  });
});

describe('testCandidates', () => {
  it('aceita teste irmão ou em __tests__, .ts ou .tsx', () => {
    expect(testCandidates('packages/a/src/x/y.ts')).toEqual([
      'packages/a/src/x/y.test.ts',
      'packages/a/src/x/__tests__/y.test.ts',
      'packages/a/src/x/y.test.tsx',
      'packages/a/src/x/__tests__/y.test.tsx',
    ]);
  });
});

describe('findMissingTests', () => {
  it('aponta fonte novo sem teste', () => {
    const missing = findMissingTests(['packages/domain/src/novo.ts'], new Set());
    expect(missing).toEqual([
      {
        file: 'packages/domain/src/novo.ts',
        expected: testCandidates('packages/domain/src/novo.ts'),
      },
    ]);
  });

  it('aceita quando o teste está no índice (versionado ou staged)', () => {
    const index = new Set([
      'packages/domain/src/novo.test.ts',
      'apps/web/src/ui/__tests__/b.test.tsx',
    ]);
    expect(
      findMissingTests(['packages/domain/src/novo.ts', 'apps/web/src/ui/b.tsx'], index),
    ).toEqual([]);
  });

  it('ignora exceções, testes e arquivos fora da regra', () => {
    const staged = [
      'packages/domain/src/index.ts',
      'packages/domain/src/novo.test.ts',
      'README.md',
      'apps/web/src/app/page.tsx',
    ];
    expect(findMissingTests(staged, new Set())).toEqual([]);
  });

  it('normaliza barras invertidas do Windows', () => {
    expect(findMissingTests(['packages\\domain\\src\\novo.ts'], new Set())).toHaveLength(1);
  });
});
