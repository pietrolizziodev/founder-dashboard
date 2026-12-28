// The demo keeps everything in this browser. It follows the same rules as the server (app/core/rules.js),
// and you can look at it as either partner, so a proposal can be sent from one side and decided from the other.
import { COLLECTIONS, canDelete, canEdit, changesBetween, checkProposal, clean, nameOf } from '../core/rules.js';
import { PEOPLE, createDemoData } from '../core/demo-data.js';

const KEY = 'founder-dashboard-demo-1';
export const DEFAULT_WORKSPACE = { name: 'Fennmoor', currency: 'EUR', withPartner: true, modules: {} };
const copy = (value) => JSON.parse(JSON.stringify(value));

export class StoreError extends Error {
  constructor(message, fields = []) { super(message); this.name = 'StoreError'; this.fields = fields; }
}

export function createDemoStore({ now = () => new Date(), storage = browserStorage() } = {}) {
  let state = read() || fresh();
  const listeners = new Set();

  function fresh() { return { me: PEOPLE[0].id, workspace: copy(DEFAULT_WORKSPACE), records: createDemoData(now()), made: now().toISOString().slice(0, 10), touched: false }; }
  function read() {
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || 'null');
      // Untouched demo data is made again on a new day, otherwise "today" would be empty.
      return saved?.records?.tasks && (saved.touched || saved.made === now().toISOString().slice(0, 10)) ? saved : null;
    } catch { return null; }
  }
  function save(collections) {
    state.touched = true;
    try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* private window or full storage: it lasts until the page closes */ }
    listeners.forEach((f) => f(collections));
  }
  const stamp = () => now().toISOString();
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (n) => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
  const table = (collection) => { if (!COLLECTIONS[collection]) throw new StoreError('Unknown section.'); return state.records[collection]; };
  const find = (collection, id) => { const r = table(collection).find((x) => x.id === id); if (!r) throw new StoreError('This item no longer exists.'); return r; };
  const log = (collection, record, action, changes = {}, actor = state.me) => {
    state.records.activity.unshift({ id: newId(), actor, collection, recordId: record.id, action, name: nameOf(collection, record) || record.targetName || '', changes, created: stamp() });
    state.records.activity.length = Math.min(state.records.activity.length, 300);
  };
  const checked = (collection, input, partial) => { const { data, errors } = clean(collection, input, partial); if (errors.length) throw new StoreError(errors[0].message, errors); return data; };
  const partnerId = () => PEOPLE.find((p) => p.id !== state.me).id;

  return {
    kind: 'demo',
    async session() { return { me: PEOPLE.find((p) => p.id === state.me), people: copy(PEOPLE), workspace: copy(state.workspace) }; },
    async list(name) { return copy(state.records[name] || []); },
    async create(collection, input, space = 'personal') {
      const record = { id: newId(), owner: state.me, space: space === 'shared' ? 'shared' : 'personal', ...checked(collection, input, false), created: stamp(), updated: stamp() };
      table(collection).unshift(record); log(collection, record, 'create'); save([collection, 'activity']);
      return copy(record);
    },
    // Many rows at once, one line in the activity log.
    async createMany(collection, inputs, space = 'shared') {
      const rows = inputs.map((input) => ({ id: newId(), owner: state.me, space, ...checked(collection, input, false), created: stamp(), updated: stamp() }));
      table(collection).unshift(...rows);
      log(collection, { id: '', name: `${rows.length} rows from a file`, title: `${rows.length} rows from a file` }, 'import'); save([collection, 'activity']);
      return rows.length;
    },
    async update(collection, id, input) {
      const record = find(collection, id);
      if (!canEdit(record, state.me)) throw new StoreError('This belongs to your partner. Send a proposal instead.');
      const data = checked(collection, input, true), changes = changesBetween(collection, record, data);
      Object.assign(record, data, { updated: stamp() });
      if (Object.keys(changes).length) log(collection, record, 'update', changes);
      save([collection, 'activity']);
      return copy(record);
    },
    async remove(collection, id) {
      const record = find(collection, id);
      if (!canDelete(record, state.me)) throw new StoreError('Only the person who added this can delete it. Send a proposal instead.');
      state.records[collection] = table(collection).filter((r) => r.id !== id); log(collection, record, 'delete'); save([collection, 'activity']);
    },
    async propose({ collection, action, targetId = '', data = {}, reason = '' }) {
      const target = targetId ? table(collection).find((r) => r.id === targetId) : null;
      const result = checkProposal({ collection, action, data, reason }, state.me, partnerId(), target);
      if (result.errors.length) throw new StoreError(result.errors[0]);
      const proposal = { id: newId(), from: state.me, to: partnerId(), collection, action, targetId, targetName: nameOf(collection, target || result.data), data: result.data, reason: result.reason, status: 'pending', note: '', created: stamp(), updated: stamp() };
      state.records.proposals.unshift(proposal); log('proposals', proposal, 'propose'); save(['proposals', 'activity']);
      return copy(proposal);
    },
    async decide(id, accept, note = '') {
      const p = state.records.proposals.find((x) => x.id === id);
      if (!p || p.to !== state.me || p.status !== 'pending') throw new StoreError('Only the person who received a proposal can decide it, and only once.');
      Object.assign(p, { note: String(note).slice(0, 500), updated: stamp() });
      if (!accept) { p.status = 'declined'; log('proposals', p, 'decline'); save(['proposals', 'activity']); return copy(p); }
      const list = table(p.collection), target = list.find((r) => r.id === p.targetId);
      if (p.action !== 'create' && (!target || target.owner !== state.me)) { p.status = 'failed'; p.note = 'The item no longer exists.'; save(['proposals']); return copy(p); }
      if (p.action === 'create') {
        const record = { id: newId(), owner: state.me, space: 'personal', ...p.data, created: stamp(), updated: stamp() };
        list.unshift(record); p.targetId = record.id; log(p.collection, record, 'accept');
      } else if (p.action === 'update') {
        const changes = changesBetween(p.collection, target, p.data);
        Object.assign(target, p.data, { updated: stamp() }); log(p.collection, target, 'accept', changes);
      } else { state.records[p.collection] = list.filter((r) => r !== target); log(p.collection, target, 'accept-delete'); }
      p.status = 'accepted'; save(['proposals', 'activity', p.collection]);
      return copy(p);
    },
    async saveWorkspace(patch) { Object.assign(state.workspace, copy(patch)); save(['workspace']); },
    async switchPerson() { state.me = partnerId(); save(['session']); },
    async reset() { state = fresh(); try { storage?.removeItem(KEY); } catch { /* nothing to remove */ } listeners.forEach((f) => f(['session'])); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}

function browserStorage() { try { return globalThis.localStorage; } catch { return null; } }
