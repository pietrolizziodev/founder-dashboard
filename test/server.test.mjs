// Starts the real thing from the command line, in an empty folder, and runs the same contract as the demo against it.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createPocketBaseStore } from '../web/app/store/pocketbase.js';
import { contract } from './contract.mjs';

const BIN = fileURLToPath(new URL('../bin/founder-dashboard.mjs', import.meta.url)), PORT = 8300 + (process.pid % 500), URL_ = `http://127.0.0.1:${PORT}/`;
const PASS = { nora: 'a long password 1', elias: 'a long password 2' };
let folder, child, key, stores, output = '';

function start(extra = []) {
  output = '';
  child = spawn(process.execPath, [BIN, 'start', '--data', folder, '--port', String(PORT), ...extra], { stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (text) => { output += text; if (/Ctrl\+C/.test(output)) resolve(output); });
    child.once('exit', (code) => reject(new Error(`stopped with ${code}: ${output}`)));
  });
}
const stop = () => new Promise((resolve) => { child.removeAllListeners('exit'); child.once('exit', resolve); child.kill('SIGTERM'); });
const post = (path, body, token = '') => fetch(`${URL_}api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: token }, body: JSON.stringify(body) });
const signIn = async (who) => { const store = createPocketBaseStore(URL_); await store.signIn(`${who}@example.com`, PASS[who]); return store; };

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'founder-'));
  key = (await start()).match(/key=(\S+)/)[1];
  const setup = createPocketBaseStore(URL_), person = (name) => ({ name, email: `${name.toLowerCase()}@example.com`, password: PASS[name.toLowerCase()] });
  await assert.rejects(setup.setup({ key: 'guess', company: 'X', currency: 'EUR', people: [person('Nora')] }), /not valid/);
  await assert.rejects(setup.setup({ key, company: 'X', currency: 'EUR', people: [{ ...person('Nora'), password: 'short' }] }), /at least 10/);
  assert.equal((await fetch(`${URL_}config.json`).then((r) => r.json())).setupNeeded, true, 'a refused setup leaves nothing behind');
  await setup.setup({ key, company: 'Fennmoor', currency: 'EUR', people: [person('Nora'), person('Elias')] });
  stores = { nora: await signIn('nora'), elias: await signIn('elias') };
});
after(async () => { if (child) await stop(); await rm(folder, { recursive: true, force: true }); });

contract('server', async () => stores);

test('server: the setup works once', async () => {
  assert.equal((await post('founder/setup', { key, company: 'Mine now', currency: 'EUR', people: [{ name: 'Eve', email: 'eve@example.com', password: 'a long password 3' }] })).status, 403);
  assert.equal((await fetch(`${URL_}config.json`).then((r) => r.json())).setupNeeded, false);
});
test('server: without signing in you see nothing and write nothing', async () => {
  for (const name of ['tasks', 'transactions', 'clients', 'proposals', 'activity', 'workspace', 'users']) {
    const answer = await fetch(`${URL_}api/collections/${name}/records`); assert.equal((await answer.json()).items?.length ?? 0, 0, name);
  }
  assert.notEqual((await post('collections/tasks/records', { title: 'Hello' })).status, 200);
  assert.notEqual((await post('collections/users/records', { email: 'eve@example.com', password: 'a long password 3', passwordConfirm: 'a long password 3', side: 'a' })).status, 200);
  for (const path of ['founder/propose', 'founder/decide', 'founder/import', 'founder/partner']) assert.equal((await post(path, {})).status, 401, path);
});
test('server: the safeguards hold when the interface is skipped', async () => {
  const { token, record } = await (await post('collections/users/auth-with-password', { identity: 'nora@example.com', password: PASS.nora })).json();
  const send = (method, path, body) => fetch(`${URL_}api/collections/${path}`, { method, headers: { 'content-type': 'application/json', authorization: token }, body: JSON.stringify(body) });
  const { people } = await stores.nora.session(), elias = people.find((p) => p.id !== record.id);
  const made = await (await send('POST', 'tasks/records', { title: 'For him', owner: elias.id })).json();
  assert.equal(made.owner, record.id, 'you cannot create something in the name of your partner');
  assert.notEqual((await send('PATCH', `tasks/records/${made.id}`, { title: 'x', space: 'shared' })).status, 200);
  assert.notEqual((await send('POST', 'activity/records', { collection: 'tasks', action: 'create', name: 'fake' })).status, 200);
  assert.notEqual((await send('POST', 'proposals/records', { from: elias.id, to: record.id, collection: 'tasks', action: 'create', status: 'pending', data: {} })).status, 200);
  const waiting = await stores.elias.propose({ collection: 'tasks', action: 'create', data: { title: 'Ask' } });
  assert.notEqual((await send('PATCH', `proposals/records/${waiting.id}`, { status: 'accepted' })).status, 200);
  assert.notEqual((await send('PATCH', `users/records/${record.id}`, { side: 'b' })).status, 200);
  assert.notEqual((await send('PATCH', `users/records/${elias.id}`, { password: 'a long password 9', passwordConfirm: 'a long password 9' })).status, 200);
  assert.notEqual((await send('DELETE', `users/records/${elias.id}`)).status, 204);
  assert.equal((await fetch(`${URL_}api/collections/users/records`, { headers: { authorization: token } }).then((r) => r.text())).includes('tokenKey'), false);
});
test('server: files outside the web folder are not served', async () => {
  for (const path of ['server/hooks/main.pb.js', '../package.json', '%2e%2e/package.json', 'pb_data/data.db', 'missing.html']) assert.equal((await fetch(URL_ + path)).status, 404, path);
  const page = await fetch(URL_); assert.equal(page.headers.get('content-security-policy'), "frame-ancestors 'self'");
});
test('server: a forgotten password, a restart, a frame that is allowed', async () => {
  await stores.nora.create('notes', { text: 'Survives a restart' });
  const made = spawnSync(process.execPath, [BIN, 'password', 'elias@example.com', '--data', folder], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  await stop();
  await start(['--allow-frame', 'https://intranet.example.com/page']);
  assert.ok(!/setup/.test(output));
  const page = await fetch(URL_); assert.equal(page.headers.get('content-security-policy'), "frame-ancestors 'self' https://intranet.example.com"); assert.equal(page.headers.get('x-frame-options'), null);
  const again = createPocketBaseStore(URL_);
  await assert.rejects(again.signIn('elias@example.com', PASS.elias), /not right/);
  await again.signIn('elias@example.com', made.stdout.match(/: (\S{16})\n/)[1]);
  assert.ok((await again.list('notes')).some((n) => n.text === 'Survives a restart'));
  assert.notEqual(spawnSync(process.execPath, [BIN, 'password', 'nobody@example.com', '--data', folder], { encoding: 'utf8' }).status, 0);
});
