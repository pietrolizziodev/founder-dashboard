#!/usr/bin/env node
// founder-dashboard          the demo, with invented data, on this computer
// founder-dashboard start    the real one: accounts, a database in a folder of yours
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';
import { getPocketBase } from './pocketbase.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HELP = `Founder Dashboard

  founder-dashboard                      open the demo, with invented data
  founder-dashboard start                start the real one, with accounts and a database
  founder-dashboard password EMAIL       make a new password for someone who forgot theirs
  founder-dashboard admin EMAIL          open the database panel of PocketBase to you

Options
  --port 4180            another port (8090 for start)
  --data ./my-company    where start keeps the database (default: ./founder-dashboard-data)
  --host 0.0.0.0         let other devices on your network connect (default: only this computer)
  --config ./config.json your own list of modules
  --allow-frame URL      let the page at this address show the dashboard in a frame
`;

function read(args) {
  const options = { words: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-h' || args[i] === '--help') options.help = true;
    else if (args[i].startsWith('--')) {
      const [name, joined] = args[i].slice(2).split(/=(.*)/s), value = joined ?? args[++i];
      if (!['port', 'data', 'host', 'config', 'allow-frame'].includes(name)) throw new Error(`Unknown option --${name}. See --help.`);
      if (!value || value.startsWith('--')) throw new Error(`--${name} needs a value.`);
      options[name] = value;
    } else options.words.push(args[i]);
  }
  const port = options.port === undefined ? null : Number(options.port);
  if (port !== null && !(Number.isInteger(port) && port >= 0 && port < 65536)) throw new Error('--port needs a number up to 65535.');
  return { ...options, port };
}

async function demo({ port, host = '127.0.0.1' }) {
  const wanted = port ?? 4180;
  // A busy port is not a reason to stop: the next free one is used, unless you asked for that one.
  const { url } = await serve({ port: wanted, host }).catch((error) => { if (error.code === 'EADDRINUSE' && port === null) return serve({ port: 0, host }); throw error; });
  console.log(`\n  The demo is open at ${url}\n  Invented data, kept in your browser. For your own company: founder-dashboard start\n  Ctrl+C to stop\n`);
}

async function place(options) {
  const data = resolve(options.data || 'founder-dashboard-data');
  await mkdir(data, { recursive: true });
  const program = await getPocketBase();
  const common = ['--dir', join(data, 'pb_data'), '--hooksDir', join(ROOT, 'server/hooks'), '--migrationsDir', join(ROOT, 'server/migrations'), '--automigrate=false'];
  const run = (args, env = {}) => {
    const { status, stderr, stdout } = spawnSync(program, [...args, ...common], { env: { ...process.env, ...env }, encoding: 'utf8' });
    if (status !== 0) throw new Error((stderr || stdout).replace(/\u001b\[\d+m/g, '').trim().split('\n').pop() || 'PocketBase stopped.');
  };
  return { data, program, common, run, isNew: !(await stat(join(data, 'pb_data/data.db')).catch(() => null)) };
}

async function start(options) {
  const port = options.port ?? 8090, host = options.host || '127.0.0.1', key = randomBytes(18).toString('base64url');
  if (options.config) JSON.parse(await readFile(resolve(options.config), 'utf8'));
  if (options['allow-frame'] && new URL(options['allow-frame']).origin === 'null') throw new Error('--allow-frame needs an address such as https://intranet.example.com');
  const { data, program, common, run, isNew } = await place(options);
  // Without an administrator PocketBase opens its own setup page. This one has a random password that nobody knows; "admin" makes one for you.
  if (isNew) run(['superuser', 'upsert', 'nobody@founder-dashboard.local', randomBytes(24).toString('base64url')]);
  const child = spawn(program, ['serve', '--http', `${host}:${port}`, '--publicDir', join(ROOT, 'web'), '--indexFallback=false', '--hooksWatch=false', ...common], {
    env: { ...process.env, FOUNDER_SETUP_KEY: key, FOUNDER_CONFIG: options.config ? resolve(options.config) : '', FOUNDER_FRAMES: options['allow-frame'] ? new URL(options['allow-frame']).origin : '' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let last = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (text) => { last = String(text).trim() || last; });
  child.on('exit', (code) => { if (!stopping) { console.error(`\n  The server stopped. ${last.replace(/\u001b\[\d+m/g, '').split('\n').pop()}`); process.exit(code || 1); } });
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stopping = true; child.once('exit', () => process.exit(0)); child.kill(); });

  const local = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}/`;
  for (let i = 0; i < 100; i++) {
    const config = await fetch(`${local}config.json`).then((r) => (r.ok ? r.json() : null), () => null);
    if (config) {
      console.log(config.setupNeeded ? `\n  Open this address to create the accounts. The key works until you stop the server:\n  ${local}#/setup?key=${key}\n` : `\n  Your dashboard is open at ${local}\n`);
      if (host === '0.0.0.0') for (const list of Object.values(networkInterfaces())) for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  On the same network: http://${n.address}:${port}/ (not encrypted: see docs/INSTALL.md)`);
      console.log(`  Data: ${data}\n  Ctrl+C to stop\n`);
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  child.kill();
  throw new Error('The server did not answer in 15 seconds.');
}

const newPassword = () => randomBytes(12).toString('base64url');
async function password(options) {
  const email = options.words[1];
  if (!email) throw new Error('Write the email: founder-dashboard password someone@example.com');
  const { run, isNew } = await place(options), made = newPassword();
  if (isNew) throw new Error('There is no dashboard in this folder. Use --data to say where it is.');
  try { run(['founder-password', email], { FOUNDER_NEW_PASSWORD: made }); } catch { throw new Error(`Nobody here has the email ${email}.`); }
  console.log(`\n  New password for ${email}: ${made}\n  Change it in Settings after signing in.\n`);
}
async function admin(options) {
  const email = options.words[1];
  if (!email) throw new Error('Write your email: founder-dashboard admin you@example.com');
  const { run } = await place(options), made = newPassword();
  run(['superuser', 'upsert', email, made]);
  console.log(`\n  Database panel: http://127.0.0.1:8090/_/ (while "start" is running)\n  Email: ${email}\n  Password: ${made}\n`);
}

try {
  const options = read(process.argv.slice(2)), command = options.words[0] || 'demo';
  const run = { demo, start, password, admin }[command];
  if (options.help || !run) { if (!run) console.error(`Unknown command: ${command}\n`); console.log(HELP); process.exit(run ? 0 : 1); }
  await run(options);
} catch (error) { console.error(`\n  ${error.code === 'EADDRINUSE' ? 'This port is busy. Choose another one with --port.' : error.message}\n`); process.exit(1); }
