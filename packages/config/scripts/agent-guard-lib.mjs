// Guarda dos comandos de shell dos agentes (hook PreToolUse do Claude Code, em
// .claude/hooks/guard-bash.mjs). As regras "deny" do .claude/settings.json pegam a forma
// simples; aqui pegam-se as variações (flag no meio, -chdir, variável de ambiente).
// É segunda linha de defesa, não garantia. Lógica pura para ser testada.

/**
 * `word` como comando: no início, depois de `;`, `&`, `|`, `(`, `$(` ou quebra de linha,
 * com atribuições `VAR=x` opcionais antes. Texto dentro de mensagem de commit não conta.
 * @param {string} word
 */
const command = (word) => String.raw`(?:^|[;&|(\n]|\$\()\s*(?:\w+=\S*\s+)*(?:${word})\b[^|;&\n]*?`;

/** Antes de um caminho: início, espaço, aspas, "=" ou barra. */
const PATH_START = String.raw`(?<=^|[\s'"=/\\])`;
const READERS = [
  'cat',
  'type',
  'more',
  'less',
  'head',
  'tail',
  'bat',
  'nl',
  'strings',
  'xxd',
  'od',
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'ag',
  'awk',
  'sed',
  'cut',
  'sort',
  'Get-Content',
  'gc',
  'Select-String',
  'sls',
  'findstr',
].join('|');

/** @type {{ re: RegExp, motivo: string }[]} */
export const RULES = [
  {
    re: new RegExp(String.raw`${command('git')}\s--no-verify\b`),
    motivo: '--no-verify pula os hooks do git. Corrija o que o hook apontou (CONTRIBUTING.md).',
  },
  {
    re: new RegExp(
      String.raw`${command('git')}\bcommit\b[^|;&\n]*?\s-(?!-)[a-zA-Z]*n[a-zA-Z]*(?=\s|$)`,
    ),
    motivo: 'git commit -n pula os hooks do git (CONTRIBUTING.md).',
  },
  {
    re: /\bHUSKY\s*=\s*['"]?0\b/,
    motivo: 'HUSKY=0 desliga os hooks do git (CONTRIBUTING.md).',
  },
  {
    re: /core\.hooksPath\s*=|\bconfig\b[^|;&\n]*core\.hooksPath\s+[^\s|;&]/,
    motivo: 'mudar core.hooksPath desliga os hooks do Husky.',
  },
  {
    re: new RegExp(String.raw`${command('terraform')}\s(?:apply|destroy)\b`),
    motivo:
      'terraform apply/destroy fica com uma pessoa, no terminal dela (infra/terraform/README.md).',
  },
  {
    re: new RegExp(String.raw`${command('git')}\bpush\b[^|;&\n]*?\s(?:--force|-f\b)`),
    motivo: 'push forçado (inclusive --force-with-lease) reescreve histórico; peça a uma pessoa.',
  },
  {
    re: new RegExp(
      String.raw`${command(READERS)}${PATH_START}\.env(?!\.example)(?:\.[\w-]+)?(?=$|[\s'"\x60;|&)])`,
      'i',
    ),
    motivo: 'não leia .env reais (segredos); use o .env.example ou peça o valor à pessoa.',
  },
];

/**
 * Motivo do bloqueio do comando, ou null se pode rodar.
 * @param {string} shellCommand
 */
export function blockReason(shellCommand) {
  const semMensagem = shellCommand.replace(MENSAGEM_COMMIT, '$1""');
  return RULES.find(({ re }) => re.test(semMensagem))?.motivo ?? null;
}

/** Texto entre aspas depois de `-m`/`-am`/`--message`: é mensagem, não flag. */
const MENSAGEM_COMMIT = /(\s(?:-[a-zA-Z]*m|--message)(?:=|\s*))("(?:[^"\\]|\\.)*"|'[^']*')/g;

/**
 * Lê a entrada JSON do hook PreToolUse e devolve o motivo do bloqueio (ou null).
 * Entrada inválida não bloqueia: as regras "deny" do settings continuam valendo.
 * @param {string} hookInput
 */
export function blockReasonFromHookInput(hookInput) {
  try {
    const shellCommand = JSON.parse(hookInput)?.tool_input?.command;
    return typeof shellCommand === 'string' ? blockReason(shellCommand) : null;
  } catch {
    return null;
  }
}
