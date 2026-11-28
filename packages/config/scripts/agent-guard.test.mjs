import { describe, expect, it } from 'vitest';
import { blockReason, blockReasonFromHookInput } from './agent-guard-lib.mjs';

describe('guarda de comandos dos agentes', () => {
  it.each([
    'git commit --no-verify -m "x"',
    'git commit -m "feat(F01): ficha" --no-verify',
    'git push --no-verify',
    'git commit -nm "x"',
    'git commit -a -n -m "x"',
    'HUSKY=0 git commit -m "x"',
    '$env:HUSKY = "0"; git commit -m x',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git config core.hooksPath /tmp/vazio',
    'terraform apply',
    'terraform -chdir=infra/terraform/envs/dev apply -auto-approve',
    'cd infra/terraform/envs/dev && terraform destroy',
    'git push --force origin main',
    'git push --force-with-lease',
    'git push -f',
    'cat apps/web/.env.local',
    'Get-Content infra/.env',
    'grep SECRET packages/db/.env',
    "type 'infra\\.env'",
  ])('bloqueia: %s', (command) => {
    expect(blockReason(command)).not.toBeNull();
  });

  it.each([
    'git commit -m "feat(F01): ficha 360"',
    'pnpm lint && pnpm typecheck && pnpm test',
    'terraform plan',
    'terraform plan -destroy',
    'terraform -chdir=infra/terraform/envs/dev validate',
    'cat apps/web/.env.example',
    'cp -n infra/.env.example infra/.env',
    'rg "process.env.DATABASE_URL" packages',
    'node --env-file-if-exists=.env --import tsx src/seed.cli.ts',
    'git push origin feat/F03-checklist',
    'git config --get core.hooksPath',
    'git commit -m "docs(infra): explica terraform apply manual"',
    'git commit -m "docs(repo): proíbe --no-verify e push --force"',
    "git commit -am 'fix(repo): flag -n do commit'",
    'git commit --message="docs: sem --no-verify"',
    'git commit -m "$(cat <<\'EOF\'\nchore(repo): x\n\nnunca use --no-verify nem leia .env reais\nEOF\n)"',
  ])('permite: %s', (command) => {
    expect(blockReason(command)).toBeNull();
  });

  it('lê o comando da entrada JSON do hook', () => {
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'terraform apply' } });
    expect(blockReasonFromHookInput(input)).toMatch(/terraform apply/);
    expect(blockReasonFromHookInput('{"tool_input":{"command":"pnpm test"}}')).toBeNull();
  });

  it('não bloqueia entrada inválida (o settings continua valendo)', () => {
    expect(blockReasonFromHookInput('não é json')).toBeNull();
    expect(blockReasonFromHookInput('{}')).toBeNull();
  });
});
