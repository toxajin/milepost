import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
process.env.NEXT_TELEMETRY_DISABLED = '1';
// Only Nest receives the optional server key, including during live reload.
const ledger = process.env.MILEPOST_ROUTE_LEDGER;
delete process.env.MILEPOST_ROUTE_LEDGER;
const routeKey = process.env.MILEPOST_GOOGLE_ROUTES_KEY;
delete process.env.MILEPOST_GOOGLE_ROUTES_KEY;
const dev = process.argv.includes('dev');
const role = process.argv[2] ?? 'demo';
if (!['demo', 'dev', 'migrate', 'app'].includes(role)) throw Error('Unknown startup role');
const port = process.env.PORT || '3000';
const host = process.env.WEB_HOST || '127.0.0.1';
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
  }, 4500).unref();
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function run(...args) {
  const env =
    args.at(-1) === 'api/dist/main.js' && routeKey
      ? { ...process.env, MILEPOST_GOOGLE_ROUTES_KEY: routeKey, MILEPOST_ROUTE_LEDGER: ledger }
      : process.env;
  const child = spawn(process.execPath, args, { stdio: 'inherit', env });
  children.add(child);
  child.on('error', (e) => {
    console.error(e);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(args[0] + ' stopped (' + (signal ?? code) + ')');
      stop(code || 1);
    }
  });
}
// Kubernetes runs a single migration Job before starting either Deployment.
if (role !== 'app') {
  const migration = spawnSync(
    process.execPath,
    [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    { cwd: 'api', stdio: 'inherit' },
  );
  if (migration.status !== 0) process.exit(1);
  if (role === 'migrate') process.exit(0);
}
// Only the laptop's development image watches source changes.
const watchApi = dev && process.env.MILEPOST_WATCH === '1';
const watchFlags = watchApi ? ['--watch', '--watch-preserve-output'] : [];
if (watchApi) {
  run(
    'node_modules/typescript/bin/tsc',
    '-p',
    'api',
    '--watch',
    '--incremental',
    '--noEmitOnError',
    '--tsBuildInfoFile',
    'api/dist/live.tsbuildinfo',
    '--preserveWatchOutput',
  );
}
run(...watchFlags, '--dns-result-order=ipv4first', 'api/dist/main.js');
let ready = false;
for (let i = 0; i < 100 && !stopping; i++) {
  try {
    const res = await fetch('http://127.0.0.1:3311/api/dashboard', {
      signal: AbortSignal.timeout(1000),
    });
    if (res.ok && Array.isArray((await res.json()).trips)) {
      ready = true;
      break;
    }
  } catch {
    /* Nest is still starting up. */
  }
  await delay(250);
}
if (!ready && !stopping) {
  console.error('Could not start the local Nest API on 3311.');
  stop(1);
}
if (!stopping) {
  if (role !== 'app') run(...watchFlags, 'api/dist/jobs/worker.js');
  run(
    'node_modules/next/dist/bin/next',
    dev ? 'dev' : 'start',
    'web',
    '--hostname',
    host,
    '--port',
    port,
  );
}
