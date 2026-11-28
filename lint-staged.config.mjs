export default {
  '*.{ts,tsx,js,mjs,cjs}': ['eslint --fix --max-warnings=0 --no-warn-ignored', 'prettier --write'],
  '*.{json,md,yml,yaml,css}': 'prettier --write',
  // contexto dos agentes: CLAUDE.md, skills, subagentes e steering do Kiro em dia (docs/AGENTES.md)
  '{AGENTS.md,**/CLAUDE.md,.claude/**/*.md,.kiro/steering/*.md}': () => 'pnpm agents:check',
};
