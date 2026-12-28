// Turns records into sentences: the title of a proposal, a line of the activity log, the before and after of a change.
import { LABELS } from '../core/rules.js';
import { STAGES } from '../core/metrics.js';
import { dayKey, addDays } from '../core/format.js';

export const THING = { tasks: 'task', projects: 'project', goals: 'goal', events: 'event', transactions: 'transaction', clients: 'client', notes: 'note', proposals: 'proposal' };
const STATES = { todo: 'To do', doing: 'In progress', blocked: 'Blocked', paused: 'Paused', done: 'Done', ...Object.fromEntries(STAGES) };

export function proposalTitle(p) {
  if (p.action === 'create') return `New ${THING[p.collection]}: ${p.targetName}`;
  if (p.action === 'delete') return `Delete the ${THING[p.collection]} \u201c${p.targetName}\u201d`;
  return `Change the ${THING[p.collection]} \u201c${p.targetName}\u201d`;
}

export function show(app, collection, field, value) {
  const { format } = app;
  if (value === '' || value == null) return 'Not set';
  if (field === 'amount' || (field === 'value' && collection === 'clients')) return format.money(Number(value));
  if (field === 'due' || field === 'date' || field === 'focus') return format.dayYear(value);
  if (field === 'start') return `${format.dayYear(value)}, ${format.time(value)}`;
  if (field === 'status') return STATES[value] || value;
  if (field === 'type') return value === 'in' ? 'Money in' : 'Money out';
  if (field === 'period') return value === 'week' ? 'Week' : 'Month';
  return String(value);
}

export function whenText(app, moment) {
  const day = dayKey(new Date(moment)), today = app.today;
  return day === today ? `today, ${app.format.time(moment)}` : day === addDays(today, -1) ? `yesterday, ${app.format.time(moment)}` : app.format.day(day);
}

export function describe(app, a) {
  const thing = THING[a.collection] || 'item', name = a.name ? `\u201c${a.name}\u201d` : `a ${thing}`;
  const moved = a.changes?.status ? ` to ${show(app, a.collection, 'status', a.changes.status.after).toLowerCase()}` : '';
  const text = { create: `added the ${thing} ${name}`, import: `imported ${a.name}`, delete: `deleted the ${thing} ${name}`, propose: `proposed ${name}`, decline: `declined ${name}`, accept: `accepted a proposal on ${name}`, 'accept-delete': `accepted to delete ${name}`,
    update: moved ? `moved ${name}${moved}` : `changed ${Object.keys(a.changes || {}).map((f) => (LABELS[f] || f).toLowerCase()).join(', ') || 'details'} of ${name}` }[a.action] || `${a.action} ${name}`;
  return { side: a.actor ? app.sideOf(a.actor) : 'ab', who: a.actor ? app.nameOf(a.actor) : 'The server', text, when: whenText(app, a.created) };
}
