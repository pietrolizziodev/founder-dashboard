// What a store has to do, written once. The browser demo and the real server both have to pass it.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const refused = (work, words) => assert.rejects(work, (error) => { assert.match(error.message, words); return true; });

// people() gives the same company seen by the two partners: { nora, elias } with the store interface.
export function contract(name, people) {
  test(`${name}: what you add is yours, with safe starting values`, async () => {
    const { nora } = await people(), { me } = await nora.session();
    const made = await nora.create('tasks', { title: '  Call the bank  ', owner: 'someone-else', id: 'chosen-by-me', side: 'x' });
    assert.equal(made.owner, me.id); assert.equal(made.space, 'personal'); assert.equal(made.title, 'Call the bank'); assert.equal(made.status, 'todo'); assert.notEqual(made.id, 'chosen-by-me');
    assert.match(made.created, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok((await nora.list('activity')).some((a) => a.recordId === made.id && a.action === 'create' && a.actor === me.id));
  });
  test(`${name}: wrong values are refused with the name of the field`, async () => {
    const { nora } = await people();
    await assert.rejects(nora.create('transactions', { description: 'Rent', amount: 0, type: 'out', date: '2026-12-01' }), (e) => e.fields[0].field === 'amount' && /more than zero/.test(e.message));
    await refused(nora.create('transactions', { description: 'Rent', amount: 12.5, type: 'out', date: '2026-12-01' }), /whole number/);
    await refused(nora.create('transactions', { description: 'Rent', amount: 100, type: 'out', date: '2026-02-30' }), /not a valid date/);
    await refused(nora.create('tasks', { title: '' }), /Title is missing/);
    await refused(nora.create('clients', { name: 'X', status: 'king' }), /Status is not one of the options/);
  });
  test(`${name}: both read everything, personal things are changed only by their owner`, async () => {
    const { nora, elias } = await people(), mine = await nora.create('tasks', { title: 'Mine' });
    assert.ok((await elias.list('tasks')).some((t) => t.id === mine.id));
    await assert.rejects(elias.update('tasks', mine.id, { title: 'Yours' }));
    await assert.rejects(elias.remove('tasks', mine.id));
    assert.equal((await nora.list('tasks')).find((t) => t.id === mine.id).title, 'Mine');
  });
  test(`${name}: shared things are changed by both, deleted by who added them`, async () => {
    const { nora, elias } = await people(), ours = await nora.create('clients', { name: 'Harbour', value: 5000 }, 'shared');
    await elias.update('clients', ours.id, { status: 'quote' });
    const seen = (await nora.list('clients')).find((c) => c.id === ours.id);
    assert.equal(seen.status, 'quote'); assert.equal(seen.value, 5000);
    const line = (await nora.list('activity')).find((a) => a.recordId === ours.id && a.action === 'update');
    assert.deepEqual(line.changes, { status: { before: 'lead', after: 'quote' } });
    await assert.rejects(elias.remove('clients', ours.id));
    await nora.remove('clients', ours.id);
    assert.ok(!(await nora.list('clients')).some((c) => c.id === ours.id));
  });
  test(`${name}: an edit cannot move something to another person or space`, async () => {
    const { nora } = await people(), { people: both, me } = await nora.session(), task = await nora.create('tasks', { title: 'Stay' }), other = both.find((p) => p.id !== me.id);
    await nora.update('tasks', task.id, { title: 'Stay here', owner: other.id, space: 'shared' }).catch(() => {});
    const after = (await nora.list('tasks')).find((t) => t.id === task.id);
    assert.equal(after.owner, me.id); assert.equal(after.space, 'personal');
  });
  test(`${name}: a proposal changes nothing until it is accepted`, async () => {
    const { nora, elias } = await people(), task = await elias.create('tasks', { title: 'Brake test', due: '2026-12-30' });
    const { id } = await nora.propose({ collection: 'tasks', action: 'update', targetId: task.id, data: { due: '2027-01-02', owner: 'x' }, reason: 'I am away' });
    assert.equal((await elias.list('tasks')).find((t) => t.id === task.id).due, '2026-12-30');
    await refused(nora.decide(id, true), /Only the person who received/);
    assert.equal((await elias.decide(id, true, 'Fine')).status, 'accepted');
    const after = (await elias.list('tasks')).find((t) => t.id === task.id);
    assert.equal(after.due, '2027-01-02'); assert.equal(after.title, 'Brake test');
    await refused(elias.decide(id, false), /only once/);
    const kept = (await nora.list('proposals')).find((p) => p.id === id);
    assert.equal(kept.note, 'Fine'); assert.deepEqual(kept.data, { due: '2027-01-02' });
  });
  test(`${name}: a new thing proposed belongs to who accepts it, and declining leaves no trace in the list`, async () => {
    const { nora, elias } = await people(), { me } = await elias.session();
    const yes = await nora.propose({ collection: 'events', action: 'create', data: { title: 'Paint shop', start: '2027-01-05T09:00:00.000Z' } });
    const no = await nora.propose({ collection: 'tasks', action: 'create', data: { title: 'Never happens' } });
    await elias.decide(yes.id, true); assert.equal((await elias.decide(no.id, false)).status, 'declined');
    const event = (await nora.list('events')).find((e) => e.title === 'Paint shop');
    assert.equal(event.owner, me.id); assert.equal(event.space, 'personal');
    assert.ok(!(await elias.list('tasks')).some((t) => t.title === 'Never happens'));
  });
  test(`${name}: proposals are checked when they are sent`, async () => {
    const { nora } = await people(), mine = await nora.create('tasks', { title: 'My own' });
    await refused(nora.propose({ collection: 'tasks', action: 'update', targetId: mine.id, data: { title: 'x' } }), /your partner owns/);
    await refused(nora.propose({ collection: 'tasks', action: 'create', data: { title: '' } }), /Title is missing/);
    await refused(nora.propose({ collection: 'users', action: 'create', data: { name: 'Third' } }), /Unknown section/);
    await refused(nora.propose({ collection: 'tasks', action: 'delete', targetId: 'missing00000000' }), /no longer exists/);
  });
  test(`${name}: accepting a change to something that is gone says so`, async () => {
    const { nora, elias } = await people(), task = await elias.create('tasks', { title: 'Short life' });
    const { id } = await nora.propose({ collection: 'tasks', action: 'delete', targetId: task.id });
    await elias.remove('tasks', task.id);
    assert.equal((await elias.decide(id, true)).status, 'failed');
  });
  test(`${name}: card and account numbers never reach the database`, async () => {
    const { nora } = await people();
    const made = await nora.create('transactions', { description: 'Card 4111 1111 1111 1111 shop', notes: 'IBAN GB82 WEST 1234 5698 7654 32', amount: 100, type: 'out', date: '2026-12-01' }, 'shared');
    const saved = (await nora.list('transactions')).find((t) => t.id === made.id);
    assert.equal(saved.description, 'Card \u2022\u2022\u2022\u2022 1111 shop'); assert.equal(saved.notes, 'IBAN \u2022\u2022\u2022\u2022 5432');
  });
  test(`${name}: a file is imported whole or not at all, with one line in the log`, async () => {
    const { nora } = await people(), row = (n) => ({ description: `Row ${n}`, amount: n, type: 'in', date: '2026-11-03' }), before = (await nora.list('transactions')).length;
    assert.equal(await nora.createMany('transactions', [row(1), row(2), row(3)]), 3);
    assert.equal((await nora.list('transactions')).length, before + 3);
    await assert.rejects(nora.createMany('transactions', [row(4), row(0)]));
    assert.equal((await nora.list('transactions')).length, before + 3);
    assert.equal((await nora.list('activity')).filter((a) => a.action === 'import').length, 1);
  });
  test(`${name}: company settings are shared`, async () => {
    const { nora, elias } = await people();
    await nora.saveWorkspace({ name: 'Fennmoor Two', currency: 'GBP', modules: { globe: false } });
    const { workspace } = await elias.session();
    assert.equal(workspace.name, 'Fennmoor Two'); assert.equal(workspace.currency, 'GBP'); assert.equal(workspace.modules.globe, false);
  });
}
