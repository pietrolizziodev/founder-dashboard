// The same functions as the demo store, on a real server: accounts, one database for two people, live updates.
import PocketBase from '../../vendor/pocketbase.js';
import { COLLECTIONS } from '../core/rules.js';
import { StoreError } from './demo.js';

const LISTS = [...Object.keys(COLLECTIONS), 'proposals', 'activity'];
// PocketBase writes "2026-12-28 09:00:00.000Z". The rest of the app expects the T.
const known = (collection, input) => Object.fromEntries(Object.entries(input).filter(([field]) => field in COLLECTIONS[collection]));
const tidy = (r) => ({ ...r, created: r.created?.replace(' ', 'T'), updated: r.updated?.replace(' ', 'T') });

export function createPocketBaseStore(address) {
  const pb = new PocketBase(address.replace(/\/$/, '')), listeners = new Set();
  pb.autoCancellation(false);
  let workspaceId = '', live = null, waiting = new Set(), timer;

  const tell = (names) => { names.forEach((n) => waiting.add(n)); clearTimeout(timer); timer = setTimeout(() => { const list = [...waiting]; waiting = new Set(); listeners.forEach((f) => f(list)); }, 60); };
  const leave = () => { live = null; pb.realtime.unsubscribe().catch(() => {}); pb.authStore.clear(); };

  async function ask(work) {
    try { return await work(); } catch (error) {
      if (error instanceof StoreError) throw error;
      if (error.status === 401 && pb.authStore.record) { leave(); tell(['session']); throw new StoreError('You have been signed out. Sign in again.'); }
      if (error.status === 0) throw new StoreError('The server does not answer. Check that it is running.');
      if (error.status === 429) throw new StoreError('Too many tries. Wait a minute.');
      const fields = Object.entries(error.response?.data || {}).map(([field, e]) => ({ field, message: e?.message }));
      const usual = { 403: 'You are not allowed to do this.', 404: 'This item no longer exists, or it belongs to your partner.' }[error.status];
      const message = error.response?.message;
      throw new StoreError((message && !/^(Failed to|The requested resource|Something went wrong|You are not allowed)/.test(message) ? message : fields[0]?.message || usual) || 'It could not be saved. Try again.', fields);
    }
  }
  const post = (path, body) => ask(() => pb.send(`/api/founder/${path}`, { method: 'POST', body }));

  // Everything the other person does arrives here without reloading.
  function listen() {
    if (typeof EventSource === 'undefined') return;
    live ??= Promise.all([...LISTS, 'workspace'].map((name) => pb.collection(name).subscribe('*', () => tell([name])))).catch(() => { live = null; });
  }

  return {
    kind: 'pocketbase',
    async session() {
      if (!pb.authStore.isValid) return null;
      try { if (!live) await pb.collection('users').authRefresh(); } catch (error) { if (error.status !== 0) { leave(); return null; } throw error; }
      const [people, spaces] = await Promise.all([pb.collection('users').getFullList({ sort: 'side' }), pb.collection('workspace').getFullList()]);
      const { id, name, currency, withPartner, modules } = spaces[0];
      workspaceId = id; listen();
      return { me: people.find((p) => p.id === pb.authStore.record.id), people, workspace: { name, currency, withPartner, modules: modules || {} } };
    },
    list: (name) => ask(async () => (name === 'activity' ? (await pb.collection(name).getList(1, 200, { sort: '-created,-id' })).items : await pb.collection(name).getFullList({ sort: '-created', batch: 1000 })).map(tidy)),
    create: (collection, input, space = 'personal') => ask(async () => { const r = await pb.collection(collection).create({ ...known(collection, input), space, owner: pb.authStore.record.id }); tell([collection, 'activity']); return tidy(r); }),
    createMany: async (collection, rows, space = 'shared') => { const { count } = await post('import', { collection, rows, space }); tell([collection, 'activity']); return count; },
    update: (collection, id, input) => ask(async () => { const r = await pb.collection(collection).update(id, known(collection, input)); tell([collection, 'activity']); return tidy(r); }),
    remove: (collection, id) => ask(async () => { await pb.collection(collection).delete(id); tell([collection, 'activity']); }),
    propose: async (proposal) => { const r = await post('propose', proposal); tell(['proposals', 'activity']); return r; },
    decide: async (id, accept, note = '') => { const r = await post('decide', { id, accept, note }); tell(LISTS); return r; },
    saveWorkspace: (patch) => ask(async () => { await pb.collection('workspace').update(workspaceId, patch); tell(['workspace']); }),
    setup: (input) => post('setup', input),
    addPartner: async (input) => { await post('partner', input); tell(['session']); },
    signIn: (email, password) => ask(async () => { try { await pb.collection('users').authWithPassword(email, password); } catch (error) { if (error.status === 400) throw new StoreError('The email or the password is not right.'); throw error; } }),
    signOut() { leave(); tell(['session']); },
    changePassword: (oldPassword, password) => ask(async () => {
      if (password.length < 10) throw new StoreError('The new password needs at least 10 characters.');
      const { id, email } = pb.authStore.record;
      try { await pb.collection('users').update(id, { oldPassword, password, passwordConfirm: password }); } catch (error) { if (error.status === 400) throw new StoreError('The current password is not right.'); throw error; }
      await pb.collection('users').authWithPassword(email, password);
    }),
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}
