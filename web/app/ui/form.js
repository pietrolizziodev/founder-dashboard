// One dialog for adding, changing and proposing, whatever the record is.
import { weekKey } from '../core/format.js';
import { STAGES } from '../core/metrics.js';

const PROJECT_STATES = [['todo', 'To do'], ['doing', 'In progress'], ['blocked', 'Blocked'], ['paused', 'Paused'], ['done', 'Done']];
const FORMS = {
  tasks: { name: 'task', fields: [['title', 'What has to be done', 'text'], ['due', 'Due', 'date', 'half'], ['focus', 'Do it today', 'today', 'half'], ['notes', 'Notes', 'long']] },
  projects: { name: 'project', fields: [['title', 'Name', 'text'], ['area', 'Area', 'text', 'half'], ['status', 'Status', PROJECT_STATES, 'half']] },
  goals: { name: 'goal', fields: [['title', 'Goal', 'text'], ['period', 'For', [['week', 'This week'], ['month', 'This month']], 'third'], ['progress', 'Done so far', 'number', 'third'], ['target', 'Target', 'number', 'third']] },
  events: { name: 'event', fields: [['title', 'What', 'text'], ['start', 'When', 'moment'], ['notes', 'Notes', 'long']] },
  transactions: { name: 'transaction', fields: [['type', 'Direction', [['in', 'Money in'], ['out', 'Money out']], 'half'], ['amount', 'Amount', 'money', 'half'], ['description', 'Description', 'text'], ['date', 'Date', 'date', 'half'], ['category', 'Category', 'text', 'half'], ['notes', 'Notes', 'long']], help: 'Card and account numbers are cut to their last four digits when you save.' },
  clients: { name: 'client', fields: [['name', 'Name', 'text'], ['status', 'Stage', STAGES, 'half'], ['value', 'Value', 'money', 'half'], ['contact', 'Contact', 'text'], ['notes', 'Notes', 'long']] },
};
export const ADDABLE = [['tasks', 'Task'], ['events', 'Event'], ['goals', 'Goal'], ['projects', 'Project'], ['transactions', 'Transaction'], ['clients', 'Client']];

const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter((c) => c != null)); return node; };
const localMoment = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export function openForm(app, { collection, record = null, space, start = {}, propose = false }) {
  const form = FORMS[collection], { format, partner, me } = app;
  const mine = record ? app.canEdit(record) : true;
  const before = document.activeElement;
  let forPartner = propose || (record && !mine);
  const values = record || { type: 'in', status: collection === 'clients' ? 'lead' : 'todo', period: 'month', progress: 0, target: 1, date: app.today, ...start };

  const inputs = {};
  const fields = form.fields.map(([key, label, kind, size]) => {
    const id = `f-${key}`, value = values[key];
    let input;
    if (Array.isArray(kind)) {
      input = el('select', { id }, ...kind.map(([v, text]) => el('option', { value: v, textContent: text })));
      input.value = value || kind[0][0];
    } else if (kind === 'long') input = el('textarea', { id, rows: 3, value: value || '' });
    else if (kind === 'today') input = el('input', { id, type: 'checkbox', className: 'switch', checked: value === app.today });
    else {
      input = el('input', { id, type: { date: 'date', moment: 'datetime-local', number: 'number' }[kind] || 'text', autocomplete: 'off' });
      if (kind === 'money') { input.inputMode = 'decimal'; input.placeholder = format.amountInput(0); input.value = value ? format.amountInput(value) : ''; }
      else if (kind === 'moment') input.value = value ? localMoment(value) : `${app.today}T09:00`;
      else input.value = value ?? '';
      if (kind === 'number') input.min = 0;
    }
    inputs[key] = { input, kind };
    return el('div', { className: `field ${size || ''}` }, el('label', { htmlFor: id, textContent: kind === 'money' ? `${label} (${format.currency})` : label }), input);
  });

  // Who it belongs to. Choosing the partner turns the whole form into a proposal.
  let owner = null;
  if (!record && partner && !propose) {
    owner = el('select', { id: 'f-owner' }, el('option', { value: 'shared', textContent: 'Both of us' }), el('option', { value: 'personal', textContent: 'Only me' }), el('option', { value: 'partner', textContent: `${partner.name}, as a proposal` }));
    owner.value = space || (['tasks', 'goals'].includes(collection) ? 'personal' : 'shared');
    owner.addEventListener('change', () => { forPartner = owner.value === 'partner'; tell(); });
  }
  const reason = el('input', { id: 'f-reason', type: 'text', maxLength: 1000, autocomplete: 'off' });
  const reasonField = el('div', { className: 'field' }, el('label', { htmlFor: 'f-reason', textContent: 'Why (optional)' }), reason);
  const title = el('h2', { id: 'form-title' }), note = el('p', { className: 'form-note' }), problem = el('p', { className: 'form-problem', role: 'alert' });
  const submit = el('button', { type: 'submit', className: 'button primary' });
  const remove = record ? el('button', { type: 'button', className: 'button quiet danger' }) : null;
  const removable = record && app.canDelete(record);

  function tell() {
    title.textContent = forPartner ? (record ? `Propose a change to ${partner?.name}` : `Propose a new ${form.name} to ${partner?.name}`) : record ? `Edit ${form.name}` : `New ${form.name}`;
    submit.textContent = forPartner ? 'Send proposal' : record ? 'Save changes' : `Add ${form.name}`;
    note.textContent = forPartner ? `Nothing changes until ${partner?.name} accepts.` : form.help || '';
    note.hidden = !note.textContent; reasonField.hidden = !forPartner;
    if (remove) remove.textContent = removable ? 'Delete' : 'Propose to delete';
  }

  function read() {
    const data = {};
    for (const [key, { input, kind }] of Object.entries(inputs)) {
      if (kind === 'today') data[key] = input.checked ? app.today : values[key] === app.today ? '' : values[key] || '';
      else if (kind === 'money') {
        const amount = input.value.trim() ? format.parseAmount(input.value) : 0;
        if (Number.isNaN(amount)) throw Object.assign(new Error(`Write the amount as a number, for example ${format.amountInput(125000)}.`), { fields: [{ field: key }] });
        data[key] = amount;
      } else if (kind === 'moment') { if (!input.value) throw Object.assign(new Error('Choose a day and a time.'), { fields: [{ field: key }] }); data[key] = new Date(input.value).toISOString(); }
      else if (kind === 'number') data[key] = input.value === '' ? 0 : Number(input.value);
      else data[key] = input.value;
    }
    if (collection === 'goals') data.periodKey = record && record.period === data.period ? record.periodKey : data.period === 'week' ? weekKey() : app.today.slice(0, 7);
    if (collection === 'tasks' && !record) data.status = 'todo';
    return data;
  }
  const changed = (data) => Object.fromEntries(Object.entries(data).filter(([k, v]) => String(v) !== String(record[k] ?? '')));

  const body = el('form', { noValidate: true, method: 'dialog' },
    el('header', {}, title, el('button', { type: 'button', className: 'icon-button', textContent: '\u00d7', ariaLabel: 'Close', onclick: () => dialog.close() })),
    note, el('div', { className: 'fields' }, ...fields, owner && el('div', { className: 'field' }, el('label', { htmlFor: 'f-owner', textContent: 'Belongs to' }), owner), reasonField),
    problem, el('footer', {}, remove, el('span', { className: 'grow' }), el('button', { type: 'button', className: 'button', textContent: 'Cancel', onclick: () => dialog.close() }), submit));
  const dialog = el('dialog', { className: 'form' }, body);
  dialog.setAttribute('aria-labelledby', 'form-title');

  async function send(work, done) {
    submit.disabled = true; problem.textContent = '';
    try { await work(); dialog.close(); app.toast(done); } catch (error) {
      problem.textContent = error.message || 'It could not be saved. Try again.';
      Object.values(inputs).forEach(({ input }) => input.removeAttribute('aria-invalid'));
      const wrong = inputs[error.fields?.[0]?.field]?.input;
      if (wrong) { wrong.setAttribute('aria-invalid', 'true'); wrong.focus(); }
    } finally { submit.disabled = false; }
  }
  body.addEventListener('submit', (event) => {
    event.preventDefault();
    let data;
    try { data = read(); } catch (error) { send(() => { throw error; }); return; }
    if (record) data = changed(data);
    if (record && !Object.keys(data).length) { dialog.close(); return; }
    if (forPartner) send(() => app.store.propose({ collection, action: record ? 'update' : 'create', targetId: record?.id, data, reason: reason.value }), 'Proposal sent');
    else if (record) send(() => app.store.update(collection, record.id, data), 'Changes saved');
    else send(() => app.store.create(collection, data, owner ? owner.value : 'personal'), `${form.name[0].toUpperCase()}${form.name.slice(1)} added`);
  });
  // The first press asks, the second one deletes.
  remove?.addEventListener('click', () => {
    if (!remove.dataset.sure) { remove.dataset.sure = '1'; remove.textContent = removable ? 'Yes, delete it' : 'Yes, send it'; return; }
    if (removable) send(() => app.store.remove(collection, record.id), 'Deleted');
    else send(() => app.store.propose({ collection, action: 'delete', targetId: record.id, reason: reason.value }), 'Proposal sent');
  });
  dialog.addEventListener('close', () => { dialog.remove(); if (before?.isConnected) before.focus({ preventScroll: true }); });
  tell();
  document.body.append(dialog);
  dialog.showModal();
  inputs[form.fields[0][0]].input.focus();
  return dialog;
}
