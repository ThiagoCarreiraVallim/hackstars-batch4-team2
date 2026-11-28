#!/usr/bin/env node
// Hook PreToolUse (Bash) do Claude Code: bloqueia comandos proibidos pelas regras do repo
// (--no-verify, terraform apply/destroy, leitura de .env reais...). Saída 2 = bloqueia e
// devolve o motivo ao agente. Regras e testes: packages/config/scripts/agent-guard-lib.mjs.
import { blockReasonFromHookInput } from '../../packages/config/scripts/agent-guard-lib.mjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;

const reason = blockReasonFromHookInput(input);
if (reason) {
  console.error(`Bloqueado pela guarda do repo: ${reason}`);
  process.exit(2);
}
