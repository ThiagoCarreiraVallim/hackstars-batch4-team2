import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AREAS,
  checkAgentContext,
  claudeImports,
  expectedSteering,
  fileRefs,
  parseFrontmatter,
} from './agent-context-lib.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));

describe('parseFrontmatter', () => {
  it('lê chaves simples, com ou sem aspas', () => {
    const text = '---\nname: x\ndescription: "a: b"\nmodel: \'inherit\'\n---\n# corpo';
    expect(parseFrontmatter(text)).toEqual({ name: 'x', description: 'a: b', model: 'inherit' });
  });

  it('aceita CRLF e devolve null sem frontmatter', () => {
    expect(parseFrontmatter('---\r\nname: y\r\n---\r\n')).toEqual({ name: 'y' });
    expect(parseFrontmatter('# só título')).toBeNull();
  });
});

describe('referências', () => {
  it('acha #[[file:...]] do Kiro, com ou sem faixa de linhas', () => {
    expect(fileRefs('a #[[file:AGENTS.md]] b #[[file:docs/x.md:3-9]]')).toEqual([
      'AGENTS.md',
      'docs/x.md',
    ]);
  });

  it('acha só imports do Claude Code em linha própria', () => {
    expect(claudeImports('@AGENTS.md\ntexto com `@frota/domain`\n@docs/a.md\n')).toEqual([
      'AGENTS.md',
      'docs/a.md',
    ]);
  });
});

describe('expectedSteering', () => {
  const files = expectedSteering({
    skills: [{ name: 's', description: 'quando usar: x', path: '.claude/skills/s/SKILL.md' }],
    agents: [{ name: 'a', path: '.claude/agents/a.md' }],
  });

  it('gera um steering por área, skill e subagente', () => {
    expect(files.size).toBe(AREAS.length + 2);
  });

  it('só referencia o arquivo-fonte, sem copiar texto', () => {
    expect(files.get('.kiro/steering/skill-s.md')).toBe(
      '---\ninclusion: auto\nname: s\ndescription: "quando usar: x"\n---\n\n' +
        '<!-- Gerado por `pnpm agents:sync` a partir de .claude/skills/s/SKILL.md. ' +
        'Edite a fonte, não este arquivo. -->\n\n#[[file:.claude/skills/s/SKILL.md]]\n',
    );
    expect(files.get('.kiro/steering/agente-a.md')).toContain('inclusion: manual');
    expect(files.get('.kiro/steering/area-web.md')).toContain(
      'inclusion: fileMatch\nfileMatchPattern: ["apps/web/**", "packages/ui/**"]',
    );
  });
});

describe('contexto dos agentes neste repositório', () => {
  it('AGENTS.md, CLAUDE.md, skills, subagentes e steering do Kiro estão em dia', () => {
    expect(checkAgentContext(root)).toEqual([]);
  });
});
