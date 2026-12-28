import { addDays, mondayOf, plural, weekKey } from '../core/format.js';
import { change, concerns, daysLate, focusOf, goalShare, overdue, periodRange, totals, within } from '../core/metrics.js';
import { ADDABLE } from '../ui/form.js';
import { describe, proposalTitle } from '../ui/words.js';

const STATE = { todo: ['To do', ''], doing: ['In progress', 'accent'], blocked: ['Blocked', 'bad'], paused: ['Paused', ''], done: ['Done', 'good'] };
const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

export default {
  title: () => 'Today',
  state: () => ({ adding: false }),
  view(app, state, set) {
    const { data, me, format, today } = app, mine = (r) => concerns(r, me.id);
    const focus = focusOf(data.tasks, me.id, today), late = overdue(data.tasks, me.id, today).filter((t) => t.focus !== today);
    const next = data.tasks.filter((t) => mine(t) && t.status !== 'done' && t.focus !== today && (!t.due || t.due >= today)).sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1)).slice(0, 4);
    const left = focus.filter((t) => t.status !== 'done').length;
    const waiting = data.proposals.filter((p) => p.to === me.id && p.status === 'pending');
    const task = (t) => ({
      id: t.id, boxId: `do-${t.id}`, title: t.title, done: t.status === 'done', className: t.status === 'done' ? 'done' : '', ...own(app, t), editLabel: `Edit ${t.title}`,
      whenText: t.due && t.status !== 'done' ? (t.due === today ? 'today' : t.due === addDays(today, 1) ? 'tomorrow' : format.day(t.due)) : '', lateText: t.due ? `${plural(daysLate(t.due, today), 'day')} late` : '',
      toggle: (e) => app.run(() => app.store.update('tasks', t.id, { status: e.target.checked ? 'done' : 'todo' })), open: () => app.open('tasks', t),
    });
    const monday = mondayOf(today);
    const week = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(monday, i), from = new Date(`${day}T00:00`).toISOString(), to = new Date(`${addDays(day, 1)}T00:00`).toISOString();
      const events = data.events.filter((e) => mine(e) && e.start >= from && e.start < to).sort((a, b) => (a.start < b.start ? -1 : 1));
      return { weekday: format.weekday(day), number: format.dayNumber(day), className: `day${day === today ? ' now' : day < today ? ' past' : ''}${events.length ? '' : ' free'}`, empty: !events.length,
        events: events.map((e) => ({ time: format.time(e.start), title: e.title, ...own(app, e), hint: `${own(app, e).owner}: ${e.title}`, open: () => app.open('events', e) })) };
    });
    const range = periodRange('month', today), shared = data.transactions.filter((t) => t.space === 'shared');
    const now = totals(within(shared, range.from, range.to)), before = totals(within(shared, range.before, range.beforeTo)), trend = change(now.net, before.net);
    const goals = data.goals.filter((g) => mine(g) && g.periodKey === (g.period === 'week' ? weekKey() : today.slice(0, 7)));
    const projects = data.projects.filter((p) => mine(p) && p.status !== 'done');
    const facts = [left ? `${plural(left, 'thing')} to do today` : focus.length ? 'everything chosen for today is done' : 'nothing chosen for today'];
    if (late.length) facts.push(`${late.length} late`);
    if (waiting.length) facts.push(`${plural(waiting.length, 'proposal')} to decide`);
    const sentence = list(facts);
    return {
      date: format.longDay(today), summary: `${sentence[0].toUpperCase()}${sentence.slice(1)}.`,
      adding: state.adding, addOpen: state.adding ? 'true' : 'false', toggleAdd: () => set({ adding: !state.adding }),
      kinds: ADDABLE.map(([id, name]) => ({ name, add: () => { set({ adding: false }); app.add(id, id === 'tasks' ? { start: { focus: today } } : {}); } })),
      week, focus: focus.map(task), noFocus: !focus.length, focusCount: focus.length ? `${focus.length - left} of ${focus.length} done` : '', late: late.map(task), next: next.map(task),
      saveNote: (e) => { e.preventDefault(); const input = document.getElementById('quick-note'), text = input.value.trim(); if (text) app.run(async () => { await app.store.create('notes', { text }); input.value = ''; }, 'Kept'); },
      notes: data.notes.filter((n) => n.owner === me.id && !n.done).slice(0, 5).map((n) => ({ id: n.id, text: n.text, doneLabel: `Remove ${n.text}`, finish: () => app.run(() => app.store.update('notes', n.id, { done: true })),
        toTask: () => app.run(async () => { await app.store.create('tasks', { title: n.text.slice(0, 300) }); await app.store.update('notes', n.id, { done: true }); }, 'Added to your tasks') })),
      proposals: waiting.slice(0, 3).map((p) => ({ title: proposalTitle(p), reason: p.reason || 'No reason given.' })), decideTitle: `${app.partner?.name} asks`,
      month: format.month(today.slice(0, 7)), net: format.moneyRound(now.net), income: format.moneyRound(now.income), spent: format.moneyRound(now.spent),
      compare: trend === null ? '' : `${format.percent(Math.abs(trend))} ${trend >= 0 ? 'more' : 'less'} than on this day last month.`,
      spentShare: now.income ? Math.min(100, Math.round((now.spent / now.income) * 100)) : now.spent ? 100 : 0, spentLabel: `${format.moneyRound(now.spent)} spent of ${format.moneyRound(now.income)}`,
      goals: goals.map((g) => ({ id: g.id, title: g.title, ...own(app, g), count: `${g.progress} of ${g.target}`, steps: g.target <= 14 ? Array.from({ length: g.target }, (_, i) => (i < g.progress ? 'on' : 'off')) : Array.from({ length: 14 }, (_, i) => (i < Math.round(goalShare(g) * 14) ? 'on' : 'off')),
        plusLabel: `One more for ${g.title}`, plus: () => app.run(() => app.store.update('goals', g.id, { progress: g.progress + 1 })), open: () => app.open('goals', g) })), noGoals: !goals.length,
      projects: projects.slice(0, 6).map((p) => ({ id: p.id, title: p.title, area: p.area, ...own(app, p), state: STATE[p.status][0], tone: STATE[p.status][1], open: () => app.open('projects', p) })), noProjects: !projects.length,
      recent: data.activity.slice(0, 6).map((a) => describe(app, a)),
    };
  },
};
export const own = (app, record) => { const { side, label } = app.whose(record); return { side, owner: label }; };
export { STATE };
