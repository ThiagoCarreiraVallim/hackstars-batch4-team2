// Conventional Commits com escopo por funcionalidade (F01…F17, M0) ou área técnica.
const features = Array.from({ length: 17 }, (_, i) => `F${String(i + 1).padStart(2, '0')}`);

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [...features, 'M0', 'repo', 'infra', 'docs', 'auth', 'db', 'web', 'api', 'agente'],
    ],
    // F01…F17 e M0 são maiúsculos por convenção do PLANNING.md.
    'scope-case': [0],
  },
};
