// Every number on the pages is computed here from the records, so it can be tested without a browser.
import { addDays, addMonths, dayKey, fromDay, monthKey } from './format.js';

export const PERIODS = [['month', 'This month'], ['quarter', '3 months'], ['year', '12 months'], ['all', 'All']];

// First and last day of a period, and the first day of the equally long period before it (null for "all").
export function periodRange(period, today = dayKey()) {
  const month = today.slice(0, 7);
  if (period === 'all') return { from: '0000-01-01', to: today, before: null, beforeTo: null };
  const months = { month: 1, quarter: 3, year: 12 }[period];
  const from = addMonths(month, 1 - months) + '-01';
  const before = addMonths(month, 1 - months * 2) + '-01';
  // The month in progress is compared with the same days of the earlier one, not with a whole month.
  const day = Number(today.slice(8));
  const lastMonth = addMonths(month, -months);
  const lastDay = Number(addDays(addMonths(lastMonth, 1) + '-01', -1).slice(8));
  return { from, to: today, before, beforeTo: `${lastMonth}-${String(Math.min(day, lastDay)).padStart(2, '0')}` };
}

export const within = (list, from, to) => list.filter((t) => t.date >= from && t.date <= to);

export function totals(list) {
  let income = 0, spent = 0;
  for (const t of list) { if (t.type === 'in') income += t.amount; else spent += t.amount; }
  return { income, spent, net: income - spent, count: list.length };
}

// null when there is nothing to compare with: a percentage of zero says nothing.
export const change = (now, before) => (before ? (now - before) / Math.abs(before) : null);

export function byMonth(list, count, today = dayKey()) {
  const last = today.slice(0, 7);
  const months = Array.from({ length: count }, (_, i) => ({ month: addMonths(last, i - count + 1), income: 0, spent: 0 }));
  const index = new Map(months.map((m) => [m.month, m]));
  for (const t of list) {
    const m = index.get(t.date.slice(0, 7));
    if (m && t.date <= today) m[t.type === 'in' ? 'income' : 'spent'] += t.amount;
  }
  return months;
}

export function byCategory(list, type, limit = 6) {
  const sums = new Map();
  for (const t of list) if (t.type === type) { const k = t.category || 'No category'; sums.set(k, (sums.get(k) || 0) + t.amount); }
  const all = [...sums].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount || (a.name < b.name ? -1 : 1));
  if (all.length <= limit) return all;
  const rest = all.slice(limit - 1);
  return [...all.slice(0, limit - 1), { name: `${rest.length} others`, amount: rest.reduce((a, c) => a + c.amount, 0) }];
}

export const STAGES = [['lead', 'Lead'], ['contacted', 'Contacted'], ['call', 'Call booked'], ['quote', 'Quote sent'], ['client', 'Client'], ['lost', 'Lost']];
export const OPEN_STAGES = ['lead', 'contacted', 'call', 'quote'];

export function pipeline(clients) {
  return STAGES.map(([id, label]) => {
    const list = clients.filter((c) => c.status === id);
    return { id, label, count: list.length, value: list.reduce((a, c) => a + c.value, 0) };
  });
}

const open = (t) => t.status !== 'done';
export const overdue = (tasks, person, today = dayKey()) => tasks.filter((t) => open(t) && t.due && t.due < today && concerns(t, person)).sort((a, b) => (a.due < b.due ? -1 : 1));
export const focusOf = (tasks, person, today = dayKey()) => tasks.filter((t) => t.focus === today && t.owner === person);
export const concerns = (record, person) => record.space === 'shared' || record.owner === person;
export const daysLate = (due, today = dayKey()) => Math.round((fromDay(today) - fromDay(due)) / 86400000);
export const goalShare = (g) => Math.max(0, Math.min(1, g.progress / (g.target || 1)));
export { monthKey };
