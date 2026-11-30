/** Self-contained integration harness. Starts real PostgreSQL and two API instances.
 * Optional binary dependency: npm install --no-save embedded-postgres@17.12.0-beta.19
 * EMBEDDED_POSTGRES_MODULE can point to an existing installation's dist/index.js.
 * BROWSER_TEST_SCRIPT=/absolute/path/tests/browser.mjs adds browser QA in the same process namespace.
 */
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const root = fileURLToPath(new URL('../', import.meta.url));
const moduleName = process.env.EMBEDDED_POSTGRES_MODULE ?? 'embedded-postgres';
const { default: EmbeddedPostgres } = await import(
  moduleName.startsWith('/') ? pathToFileURL(moduleName).href : moduleName
);
const dataDir = await mkdtemp(path.join(tmpdir(), 'pos-au-integration-'));
const dbPort = Number(process.env.TEST_PG_PORT ?? 54329);
const apiPort = Number(process.env.TEST_API_PORT ?? 3101);
const secondPort = apiPort + 1;
const databaseUrl = `postgresql://postgres:testpassword@127.0.0.1:${dbPort}/pos_au_integration`;
const apiBase = `http://localhost:${apiPort}`;
const secondBase = `http://localhost:${secondPort}`;
const serverLog = [];
const children = [];
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  TEST_DATABASE_URL: databaseUrl,
  APP_SECRET: process.env.TEST_APP_SECRET ?? randomBytes(48).toString('hex'),
  APP_ORIGIN: apiBase,
  COOKIE_SECURE: 'false',
  PORT: String(apiPort),
  API_BASE_URL: apiBase,
  APP_BASE_URL: apiBase,
  SECOND_API_URL: secondBase,
  WEB_DIST: path.join(root, 'apps/web/dist'),
};
env.TEST_APP_SECRET = env.APP_SECRET;
const postgres = new EmbeddedPostgres({
  databaseDir: dataDir,
  port: dbPort,
  user: 'postgres',
  password: 'testpassword',
  persistent: false,
  autoRehydrateSymlinks: true,
  authMethod: 'scram-sha-256',
  postgresFlags: ['-h', '127.0.0.1', '-c', 'unix_socket_directories='],
  onLog: () => {},
  onError: (value) => {
    const message = String(value);
    if (/ERROR|FATAL/.test(message)) console.error(message.trim());
  },
});

function run(args, childEnv = env) {
  return new Promise((resolve, reject) => {
    const process = spawn(globalThis.process.execPath, args, { cwd: root, env: childEnv, stdio: 'inherit' });
    process.once('error', reject);
    process.once('exit', (code, signal) =>
      code === 0 ? resolve() : reject(new Error(`Command ${args.join(' ')} exited ${code ?? signal}`))
    );
  });
}
function startApi(port, origin) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], {
    cwd: root,
    env: { ...env, PORT: String(port), APP_ORIGIN: origin },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => serverLog.push(chunk.toString()));
  child.stderr.on('data', (chunk) => serverLog.push(chunk.toString()));
  children.push(child);
  return child;
}
async function ready(url) {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('API not ready: ' + url + '\n' + serverLog.slice(-8).join(''));
}
async function stopChild(child) {
  if (child.exitCode !== null) return;
  const done = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const kill = setTimeout(() => child.kill('SIGKILL'), 12000);
  kill.unref();
  await done;
  clearTimeout(kill);
}

let failure;
try {
  await postgres.initialise();
  await postgres.start();
  const client = new pg.Client({
    connectionString: `postgresql://postgres:testpassword@127.0.0.1:${dbPort}/postgres`,
  });
  await client.connect();
  await client.query('CREATE DATABASE pos_au_integration');
  console.log(
    'QA database: PostgreSQL ' + (await client.query('SHOW server_version')).rows[0].server_version
  );
  await client.end();
  await run(['--import', 'tsx', 'apps/api/src/migrate.ts']);
  await run(['--import', 'tsx', 'apps/api/src/seed.ts']);
  startApi(apiPort, apiBase);
  startApi(secondPort, secondBase);
  await Promise.all([ready(apiBase), ready(secondBase)]);
  console.log('Two API instances ready; running isolated integration checks.');
  if (process.env.SKIP_API_TESTS !== '1') await run(['--test', 'tests/api.integration.mjs']);
  if (process.env.BROWSER_TEST_SCRIPT) {
    console.log('Running additional client integration checks with the same database and network namespace.');
    await run([process.env.BROWSER_TEST_SCRIPT]);
  }
} catch (error) {
  failure = error;
  console.error(error);
  console.error(serverLog.slice(-20).join(''));
} finally {
  for (const child of children) await stopChild(child);
  await postgres.stop().catch((error) => console.error('Database shutdown:', error.message));
}
if (failure) process.exitCode = 1;
