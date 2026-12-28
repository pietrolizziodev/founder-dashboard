import { plural } from '../core/format.js';
import { PERIODS, byCategory, byMonth, change, periodRange, totals, within } from '../core/metrics.js';
import { monthChart } from '../ui/chart.js';

const PAGE = 25, NAMES = { month: 'this month', quarter: 'in 3 months', year: 'in 12 months', all: 'since the start' }, BEFORE = { month: 'on this day last month', quarter: 'in the 3 months before', year: 'in the 12 months before' };

export default {
  title: () => 'Finance',
  state: () => ({ period: 'month', search: '', whose: 'all', shown: PAGE }),
  view(app, state, set) {
    const { data, me, partner, format, today } = app, range = periodRange(state.period, today);
    const key = (t) => (t.space === 'shared' ? 'shared' : t.owner);
    const inside = within(data.transactions, range.from, range.to), shared = inside.filter((t) => t.space === 'shared'), now = totals(shared);
    const before = range.before ? totals(within(data.transactions.filter((t) => t.space === 'shared'), range.before, range.beforeTo)) : null, trend = before && change(now.net, before.net);
    const owners = [['shared', partner ? 'Shared' : 'Company', 'ab'], [me.id, partner ? 'You' : 'Personal', me.side], ...(partner ? [[partner.id, partner.name, partner.side]] : [])];
    const categories = byCategory(shared, 'out'), most = categories[0]?.amount || 1;
    const words = state.search.trim().toLowerCase();
    const found = inside.filter((t) => (state.whose === 'all' || key(t) === state.whose) && (!words || `${t.description} ${t.category} ${t.notes}`.toLowerCase().includes(words))).sort((a, b) => (a.date === b.date ? (a.created < b.created ? 1 : -1) : a.date < b.date ? 1 : -1));
    const sum = totals(found);
    return {
      add: () => app.add('transactions'),
      periods: PERIODS.map(([id, name]) => ({ name, on: state.period === id ? 'true' : 'false', pick: () => set({ period: id, shown: PAGE }) })),
      netLabel: `Left ${NAMES[state.period]}`, net: format.moneyRound(now.net), income: format.moneyRound(now.income), spent: format.moneyRound(now.spent),
      compare: trend == null ? (state.period === 'all' ? '' : 'Nothing to compare with yet.') : `${format.percent(Math.abs(trend))} ${trend >= 0 ? 'more' : 'less'} than ${BEFORE[state.period]}`,
      chart: monthChart(byMonth(data.transactions.filter((t) => t.space === 'shared'), 12, today), format),
      owners: owners.map(([id, name, side]) => { const s = totals(inside.filter((t) => key(t) === id)); return { name, side, income: format.moneyRound(s.income), spent: format.moneyRound(s.spent), net: format.moneyRound(s.net) }; }),
      categories: categories.map((c) => ({ name: c.name, share: Math.max(1, Math.round((c.amount / most) * 100)), amount: format.moneyRound(c.amount) })), noCategories: !categories.length,
      search: state.search, setSearch: (e) => set({ search: e.target.value, shown: PAGE }), setWhose: (e) => set({ whose: e.target.value, shown: PAGE }),
      whoseOptions: [['all', 'Everyone'], ...owners].map(([id, name]) => ({ id, name, on: state.whose === id })),
      count: found.length ? `${plural(found.length, 'row')}, ${format.signed(sum.net)}` : '',
      rows: found.slice(0, state.shown).map((t) => ({ id: t.id, date: format.day(t.date), description: t.description, category: t.category, notes: t.notes, side: app.whose(t).side, owner: app.whose(t).label, className: t.type === 'in' ? 'number in' : 'number', amount: `${t.type === 'in' ? '+' : '\u2212'}${format.money(t.amount)}`, open: () => app.open('transactions', t) })),
      noRows: !found.length, emptyText: words || state.whose !== 'all' ? 'No transaction matches. Try another word or another person.' : 'No transactions in this period. Add one, or import a CSV file from Settings.',
      hasMore: found.length > state.shown, moreCount: Math.min(PAGE, found.length - state.shown), showMore: () => set({ shown: state.shown + PAGE }),
    };
  },
};
