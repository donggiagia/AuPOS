// Called by run-integration.mjs while its temporary PostgreSQL + API are alive.
import { spawn } from 'node:child_process';
const child = spawn(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'src/lib/use-pos.integration.test.tsx', '--root', 'apps/web'],
  {
    cwd: process.cwd(),
    env: { ...process.env, POS_HOOK_INTEGRATION: '1' },
    stdio: 'inherit',
  }
);
child.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
