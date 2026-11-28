// Contexto dos agentes em camadas (docs/AGENTES.md). Cada texto tem uma fonte só:
//   AGENTS.md                  contexto geral; Kiro e outras ferramentas leem direto e o
//                              Claude Code lê pelo `@AGENTS.md` do CLAUDE.md da raiz
//   <área>/CLAUDE.md           contexto da área; o Claude Code carrega ao mexer na pasta
//   .claude/skills/*/SKILL.md  skills
//   .claude/agents/*.md        subagentes
// O steering do Kiro (.kiro/steering/) é gerado daqui com só frontmatter + `#[[file:...]]`,
// então o Kiro lê o mesmo arquivo, sem cópia de texto. CLI: agent-context.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

export const GENERATED_MARK = 'Gerado por `pnpm agents:sync`';
export const STEERING_DIR = '.kiro/steering';

/** Áreas com CLAUDE.md próprio e os caminhos que ligam o steering da área no Kiro. */
export const AREAS = [
  { dir: 'apps/web', slug: 'web', patterns: ['apps/web/**', 'packages/ui/**'] },
  { dir: 'packages/domain', slug: 'domain', patterns: ['packages/domain/**'] },
  { dir: 'packages/db', slug: 'db', patterns: ['packages/db/**'] },
  {
    dir: 'packages/integrations',
    slug: 'integrations',
    patterns: ['packages/integrations/**', 'infra/prime-mock/**'],
  },
  { dir: 'packages/auth', slug: 'auth', patterns: ['packages/auth/**', 'infra/logto/**'] },
  { dir: 'infra', slug: 'infra', patterns: ['infra/**', '.github/workflows/terraform.yml'] },
  { dir: 'apps/agent', slug: 'agent', patterns: ['apps/agent/**'] },
  { dir: 'apps/api', slug: 'api', patterns: ['apps/api/**'] },
];

/**
 * Frontmatter YAML simples: uma chave `nome: valor` por linha, aspas opcionais.
 * Basta para SKILL.md e subagentes; valores em várias linhas não são suportados.
 * @param {string} text
 * @returns {Record<string, string> | null}
 */
export function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return null;
  /** @type {Record<string, string>} */
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let value = kv[2].trim();
    if (/^".*"$/.test(value)) value = JSON.parse(value);
    else if (/^'.*'$/.test(value)) value = value.slice(1, -1).replaceAll("''", "'");
    data[kv[1]] = value;
  }
  return data;
}

/** Referências `#[[file:caminho]]` (com ou sem `:linhas`) de um steering do Kiro. */
export function fileRefs(text) {
  return [...text.matchAll(/#\[\[file:([^\]:]+)(?::[\d-]+)?\]\]/g)].map((m) => m[1].trim());
}

/** Imports do Claude Code numa linha própria (`@caminho`). */
export function claudeImports(text) {
  return [...text.matchAll(/^@(\S+)\s*$/gm)].map((m) => m[1]);
}

const header = (source) =>
  `<!-- ${GENERATED_MARK} a partir de ${source}. Edite a fonte, não este arquivo. -->`;

/**
 * Steering do Kiro esperado para as fontes dadas.
 * @param {{ skills: { name: string, description: string, path: string }[],
 *           agents: { name: string, path: string }[] }} sources
 * @returns {Map<string, string>} caminho relativo à raiz → conteúdo
 */
export function expectedSteering({ skills, agents }) {
  const files = new Map();
  const add = (name, frontmatter, source) =>
    files.set(
      `${STEERING_DIR}/${name}.md`,
      `---\n${frontmatter}\n---\n\n${header(source)}\n\n#[[file:${source}]]\n`,
    );

  for (const area of AREAS) {
    const patterns = area.patterns.map((p) => JSON.stringify(p)).join(', ');
    add(
      `area-${area.slug}`,
      `inclusion: fileMatch\nfileMatchPattern: [${patterns}]`,
      `${area.dir}/CLAUDE.md`,
    );
  }
  for (const skill of skills) {
    const frontmatter = `inclusion: auto\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}`;
    add(`skill-${skill.name}`, frontmatter, skill.path);
  }
  for (const agent of agents) add(`agente-${agent.name}`, 'inclusion: manual', agent.path);
  return files;
}

/** @param {string} root */
function reader(root) {
  return {
    exists: (/** @type {string} */ path) => existsSync(join(root, path)),
    read: (/** @type {string} */ path) =>
      readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n'),
    list: (/** @type {string} */ dir) =>
      existsSync(join(root, dir)) ? readdirSync(join(root, dir), { withFileTypes: true }) : [],
  };
}

/** Skills e subagentes encontrados no repo, com o frontmatter já lido. @param {string} root */
export function collectSources(root) {
  const { exists, read, list } = reader(root);
  const skills = list('.claude/skills')
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const path = `.claude/skills/${entry.name}/SKILL.md`;
      const fm = exists(path) ? parseFrontmatter(read(path)) : null;
      return { dir: entry.name, path, name: fm?.name ?? '', description: fm?.description ?? '' };
    });
  const agents = list('.claude/agents')
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => {
      const path = `.claude/agents/${entry.name}`;
      const fm = parseFrontmatter(read(path));
      const file = entry.name.replace(/\.md$/, '');
      return { file, path, name: fm?.name ?? '', description: fm?.description ?? '' };
    });
  return { skills, agents };
}

/** Lista de arquivos .md do steering do Kiro. @param {string} root */
export function steeringFiles(root) {
  return reader(root)
    .list(STEERING_DIR)
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => `${STEERING_DIR}/${entry.name}`);
}

/**
 * Confere o contexto dos agentes. Lista vazia = tudo em dia.
 * @param {string} root raiz do repositório
 * @returns {string[]} problemas encontrados
 */
export function checkAgentContext(root) {
  const { exists, read } = reader(root);
  const problems = [];

  if (!exists('AGENTS.md')) problems.push('falta AGENTS.md na raiz');
  if (!exists('CLAUDE.md') || !claudeImports(read('CLAUDE.md')).includes('AGENTS.md')) {
    problems.push('CLAUDE.md da raiz precisa da linha "@AGENTS.md"');
  }
  for (const area of AREAS) {
    if (!exists(`${area.dir}/CLAUDE.md`)) problems.push(`falta ${area.dir}/CLAUDE.md`);
  }

  const { skills, agents } = collectSources(root);
  for (const skill of skills) {
    if (!exists(skill.path)) problems.push(`falta ${skill.path}`);
    else if (skill.name !== skill.dir)
      problems.push(`${skill.path}: "name" deve ser "${skill.dir}"`);
    if (exists(skill.path) && (!skill.description || skill.description.length > 1024)) {
      problems.push(`${skill.path}: "description" obrigatória, em uma linha, até 1024 caracteres`);
    }
  }
  for (const agent of agents) {
    if (agent.name !== agent.file) problems.push(`${agent.path}: "name" deve ser "${agent.file}"`);
    if (!agent.description) problems.push(`${agent.path}: "description" obrigatória`);
  }

  const expected = expectedSteering({ skills: skills.filter((s) => exists(s.path)), agents });
  for (const [path, content] of expected) {
    if (!exists(path)) problems.push(`falta ${path} (rode pnpm agents:sync)`);
    else if (read(path) !== content) problems.push(`${path} desatualizado (rode pnpm agents:sync)`);
  }
  for (const path of steeringFiles(root)) {
    const text = read(path);
    if (!expected.has(path) && text.includes(GENERATED_MARK)) {
      problems.push(`${path} é gerado, mas a fonte sumiu (rode pnpm agents:sync)`);
    }
    for (const ref of fileRefs(text)) {
      if (!exists(ref)) problems.push(`${path}: referência quebrada ${ref}`);
    }
  }

  for (const claude of ['CLAUDE.md', ...AREAS.map((a) => `${a.dir}/CLAUDE.md`)]) {
    if (!exists(claude)) continue;
    for (const target of claudeImports(read(claude))) {
      const resolved = posix.join(posix.dirname(claude), target);
      if (!exists(resolved)) problems.push(`${claude}: import quebrado @${target}`);
    }
  }
  return problems;
}
