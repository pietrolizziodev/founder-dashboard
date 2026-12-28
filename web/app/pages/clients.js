import { plural, dayKey } from '../core/format.js';
import { OPEN_STAGES, STAGES, pipeline } from '../core/metrics.js';

export default {
  title: () => 'Clients',
  state: () => ({ stage: 'all', search: '' }),
  view(app, state, set) {
    const { data, format } = app, stages = pipeline(data.clients), open = stages.filter((s) => OPEN_STAGES.includes(s.id));
    const openCount = open.reduce((a, s) => a + s.count, 0), openValue = open.reduce((a, s) => a + s.value, 0), words = state.search.trim().toLowerCase();
    const rank = Object.fromEntries(['quote', 'call', 'contacted', 'lead', 'client', 'lost'].map((id, i) => [id, i]));
    const rows = data.clients.filter((c) => (state.stage === 'all' || c.status === state.stage) && (!words || `${c.name} ${c.notes} ${c.contact}`.toLowerCase().includes(words))).sort((a, b) => rank[a.status] - rank[b.status] || (a.updated < b.updated ? 1 : -1));
    return {
      summary: openCount ? `${plural(openCount, 'open conversation')} worth ${format.moneyRound(openValue)} if they all said yes.` : 'No open conversations. Add the next one you want to win.',
      add: () => app.add('clients'),
      stages: [{ id: 'all', label: 'All', count: data.clients.length, value: data.clients.reduce((a, c) => a + c.value, 0) }, ...stages].map((s) => ({ id: s.id, name: s.label, count: s.count, value: s.value ? format.moneyRound(s.value) : '\u2013', on: state.stage === s.id ? 'true' : 'false', pick: () => set({ stage: s.id }) })),
      listTitle: state.stage === 'all' ? 'Everyone' : STAGES.find(([id]) => id === state.stage)[1], count: rows.length ? plural(rows.length, 'client') : '',
      search: state.search, setSearch: (e) => set({ search: e.target.value }),
      rows: rows.map((c) => ({ id: c.id, name: c.name, detail: [c.contact, c.notes].filter(Boolean).join(': ') || 'No notes yet', value: c.value ? format.moneyRound(c.value) : '', updated: format.day(dayKey(new Date(c.updated))), stageId: `stage-${c.id}`,
        options: STAGES.map(([id, name]) => ({ id, name, on: c.status === id })), move: (e) => app.run(() => app.store.update('clients', c.id, { status: e.target.value }), `${c.name} moved`), open: () => app.open('clients', c) })),
      noRows: !rows.length, emptyText: data.clients.length ? 'No client matches. Try another stage or another word.' : 'No clients yet. Add one, or import a CSV file from Settings.',
    };
  },
};
