// Conventional Commits com escopo por funcionalidade (F01…F13) ou área técnica.
const features = Array.from({ length: 13 }, (_, i) => `F${String(i + 1).padStart(2, '0')}`);

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [...features, 'repo', 'infra', 'docs', 'auth', 'db', 'web', 'agente'],
    ],
    // F01…F13 são maiúsculos por convenção do PLANNING.md.
    'scope-case': [0],
  },
};
