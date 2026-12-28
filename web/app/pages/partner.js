import { plural, weekKey } from '../core/format.js';
import { daysLate, goalShare } from '../core/metrics.js';
import { STATE } from './today.js';

export default {
  title: (app) => app.partner.name,
  view(app) {
    const { data, partner, format, today } = app, theirs = (r) => r.owner === partner.id, personal = (r) => theirs(r) && r.space === 'personal';
    const tasks = data.tasks.filter((t) => personal(t) && t.status !== 'done').sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1));
    const goals = data.goals.filter((g) => personal(g) && g.periodKey === (g.period === 'week' ? weekKey() : today.slice(0, 7)));
    const projects = data.projects.filter((p) => personal(p) && p.status !== 'done'), now = new Date().toISOString();
    const events = data.events.filter((e) => theirs(e) && e.start >= now).sort((a, b) => (a.start < b.start ? -1 : 1)).slice(0, 4);
    const ask = (collection, record) => () => app.open(collection, record);
    return {
      name: partner.name, side: partner.side, propose: () => app.add('tasks', { propose: true }), taskCount: tasks.length ? plural(tasks.length, 'open task') : '',
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, when: t.due && t.due < today ? `${plural(daysLate(t.due, today), 'day')} late` : t.focus === today ? 'today' : t.due ? format.day(t.due) : '', whenClass: t.due && t.due < today ? 'when late' : 'when', open: ask('tasks', t) })), noTasks: !tasks.length,
      goals: goals.map((g) => { const n = Math.min(g.target, 14); return { id: g.id, title: g.title, count: `${g.progress} of ${g.target}`, steps: Array.from({ length: n }, (_, i) => (i < Math.round(goalShare(g) * n) ? 'on' : 'off')), open: ask('goals', g) }; }), noGoals: !goals.length,
      projects: projects.map((p) => ({ id: p.id, title: p.title, state: STATE[p.status][0], tone: STATE[p.status][1], open: ask('projects', p) })), noProjects: !projects.length,
      events: events.map((e) => ({ title: e.title, when: `${format.longDay(e.start)}, ${format.time(e.start)}` })), noEvents: !events.length,
    };
  },
};
