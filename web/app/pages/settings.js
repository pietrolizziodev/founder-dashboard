import { CURRENCIES, LOCALES, plural } from '../core/format.js';
import { fingerprint, readTable, toCsv } from '../core/csv.js';
import { STAGES } from '../core/metrics.js';
import { getLocal, setLocal } from '../ui/local.js';

const byId = (id) => document.getElementById(id);
function download(name, text, type) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
// Banks still export files that are not UTF-8. If the text has broken letters, it is read again as Windows-1252.
async function readFile(file) {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export default {
  title: () => 'Settings',
  state: () => ({ preview: null, sure: false }),
  view(app, state, set) {
    const { store, workspace, format, data } = app, demo = store.kind === 'demo', theme = getLocal('theme', 'system'), locale = getLocal('locale', 'en-GB');
    const save = (patch, done) => app.run(() => store.saveWorkspace(patch), done);
    const bring = (collection) => async (event) => {
      const input = event.target, file = input.files[0]; input.value = '';
      if (!file) return;
      if (file.size > 5_000_000) { app.toast('This file is larger than 5 MB. Split it and import the parts.'); return; }
      const table = readTable(collection, await readFile(file), { digits: format.digits });
      const known = new Set(collection === 'clients' ? data.clients.map((c) => c.name.toLowerCase()) : data.transactions.map(fingerprint));
      const fresh = table.items.filter((i) => !known.has(collection === 'clients' ? i.name.toLowerCase() : fingerprint(i)));
      set({ preview: { collection, file: file.name, items: fresh, read: table.items.length, skipped: table.skipped, problem: table.problem } });
    };
    const p = state.preview, one = p?.collection === 'clients' ? 'client' : 'transaction';
    return {
      company: workspace.name, currencies: CURRENCIES.map((id) => ({ id, on: id === workspace.currency })),
      saveCompany: (e) => { e.preventDefault(); const name = byId('s-name').value.trim(); if (!name) return app.toast('Write a name for the company.'); return save({ name, currency: byId('s-currency').value }, 'Company saved'); },
      themes: [['system', 'Like the device'], ['light', 'Light'], ['dark', 'Dark']].map(([id, name]) => ({ name, on: theme === id ? 'true' : 'false', pick: () => { setLocal('theme', id); app.applyLook(); app.render(); } })),
      locales: LOCALES.map(([id, name]) => ({ id, name, on: id === locale })), setLocale: (e) => { setLocal('locale', e.target.value); app.applyLook(); app.render(); },
      modules: app.modules.map((m) => ({ name: m.name, about: m.about || '', inputId: `m-${m.id}`, on: workspace.modules?.[m.id] !== false, toggle: (e) => save({ modules: { ...workspace.modules, [m.id]: e.target.checked } }) })),
      peopleText: app.people.length > 1 ? `${app.people.map((x) => x.name).join(' and ')}. Both read everything, each changes their own things and the shared ones.` : 'Only you, for now.',
      canWorkAlone: app.people.length > 1, withPartner: workspace.withPartner !== false, togglePartner: (e) => save({ withPartner: e.target.checked }),
      canInvite: !demo && app.people.length === 1, invite: (e) => { e.preventDefault(); app.run(() => store.addPartner({ name: byId('i-name').value, email: byId('i-email').value, password: byId('i-pass').value }), 'Partner added'); },
      hasAccount: !demo, signOut: () => store.signOut(), changePassword: (e) => { e.preventDefault(); app.run(() => store.changePassword(byId('a-old').value, byId('a-new').value), 'Password changed'); },
      importTransactions: bring('transactions'), importClients: bring('clients'),
      preview: p && {
        title: p.items.length ? `${plural(p.items.length, `new ${one}`)} in ${p.file}` : `Nothing new in ${p.file}`,
        warning: [p.problem, p.read - p.items.length ? `${plural(p.read - p.items.length, 'row')} already here, left out.` : '', p.skipped ? `${plural(p.skipped, 'row')} without a date, a name or an amount, left out.` : ''].filter(Boolean).join(' '),
        rows: p.items.slice(0, 6).map((i) => (p.collection === 'clients' ? { first: STAGES.find(([id]) => id === i.status)[1], second: i.name, third: i.value ? format.moneyRound(i.value) : '' } : { first: format.dayYear(i.date), second: i.description, third: `${i.type === 'in' ? '+' : '\u2212'}${format.money(i.amount)}` })),
        canSave: p.items.length > 0, saveText: `Import ${plural(p.items.length, one)}`, cancel: () => set({ preview: null }), save: () => app.run(async () => { await store.createMany(p.collection, p.items); set({ preview: null }); }, 'Imported'),
      },
      exportAll: () => download('founder-dashboard.json', JSON.stringify({ exported: new Date().toISOString(), workspace, people: app.people.map(({ id, name }) => ({ id, name })), ...data }, null, 2), 'application/json'),
      exportTransactions: () => download('transactions.csv', toCsv(data.transactions.map((t) => ({ ...t, amount: (t.type === 'out' ? '-' : '') + (t.amount / 10 ** format.digits).toFixed(format.digits), whose: app.whose(t).label })), [['date', 'Date'], ['description', 'Description'], ['amount', 'Amount'], ['category', 'Category'], ['notes', 'Notes'], ['whose', 'Whose']]), 'text/csv'),
      demo, resetText: state.sure ? 'Yes, start the demo again' : 'Start the demo again', reset: () => { if (!state.sure) return set({ sure: true }); app.states = {}; return app.run(() => store.reset(), 'The demo is new again'); },
    };
  },
};
