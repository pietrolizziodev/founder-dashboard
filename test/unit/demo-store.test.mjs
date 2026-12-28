import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDemoStore } from '../../web/app/store/demo.js';
import { contract } from '../contract.mjs';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
// One demo seen from two sides: every call first switches to the right person.
contract('demo', async () => {
  const store = createDemoStore({ storage: memory() }), first = (await store.session()).me.id;
  const as = (isFirst) => new Proxy(store, { get: (s, key) => async (...args) => { if (((await s.session()).me.id === first) !== isFirst) await s.switchPerson(); return s[key](...args); } });
  return { nora: as(true), elias: as(false) };
});
test('demo: changes survive a reload, untouched data follows the calendar', async () => {
  const storage = memory(); let day = '2026-12-28T10:00:00Z';
  const now = () => new Date(day), first = createDemoStore({ now, storage });
  await first.create('tasks', { title: 'Still here' });
  day = '2026-12-31T10:00:00Z';
  assert.ok((await createDemoStore({ now, storage }).list('tasks')).some((t) => t.title === 'Still here'));
  await first.reset();
  assert.ok(!(await createDemoStore({ now, storage }).list('tasks')).some((t) => t.title === 'Still here'));
  assert.ok((await createDemoStore({ now, storage }).list('tasks')).some((t) => t.focus === '2026-12-31'));
});
test('demo: works when the browser refuses storage', async () => {
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } }, store = createDemoStore({ storage: broken });
  await store.create('tasks', { title: 'Kept in memory' }); assert.ok((await store.list('tasks')).some((t) => t.title === 'Kept in memory')); await store.reset();
});
for (const day of ['2026-12-28', '2027-01-01', '2027-03-01', '2028-02-29', '2027-08-31', '2027-10-31']) {
  test(`demo data makes sense on ${day}`, async () => {
    const store = createDemoStore({ now: () => new Date(`${day}T10:00:00`), storage: memory() }), t = await store.list('transactions');
    assert.ok(t.length > 300); assert.ok(t.every((x) => x.date <= day)); assert.ok(t.some((x) => x.date.startsWith(day.slice(0, 7)) && x.type === 'in'), 'the month in progress has income');
    assert.equal(new Set(t.map((x) => x.id)).size, t.length);
    assert.equal((await store.list('proposals')).filter((p) => p.status === 'pending').length, 3);
  });
}
