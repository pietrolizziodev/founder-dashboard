// Made by scripts/sync-rules.mjs from web/app/core/rules.js. Change that file, not this one.
// The rules of the dashboard, in one place: what a record looks like, who may change it, how a proposal is applied.
// The browser demo runs this file, and the server runs a copy of it (server/hooks/rules.js, made by scripts/sync-rules.mjs).
// It has no imports and uses no browser or Node.js feature, so it runs in both.

const COLLECTIONS = {
  tasks: {
    title: { type: 'text', required: true, max: 300 },
    notes: { type: 'text', max: 5000 },
    status: { type: 'choice', values: ['todo', 'doing', 'done'], initial: 'todo' },
    due: { type: 'day' },
    focus: { type: 'day' },
  },
  projects: {
    title: { type: 'text', required: true, max: 300 },
    area: { type: 'text', max: 200 },
    status: { type: 'choice', values: ['todo', 'doing', 'blocked', 'paused', 'done'], initial: 'todo' },
  },
  goals: {
    title: { type: 'text', required: true, max: 300 },
    period: { type: 'choice', values: ['week', 'month'], initial: 'month' },
    periodKey: { type: 'period', required: true },
    target: { type: 'whole', min: 1, initial: 1 },
    progress: { type: 'whole', min: 0, initial: 0 },
  },
  events: {
    title: { type: 'text', required: true, max: 300 },
    start: { type: 'moment', required: true },
    notes: { type: 'text', max: 2000 },
  },
  // Amounts are whole numbers in the smallest unit of the currency: 12.50 is 1250.
  transactions: {
    description: { type: 'text', required: true, max: 300, hideNumbers: true },
    amount: { type: 'whole', required: true, min: 1 },
    type: { type: 'choice', values: ['in', 'out'], initial: 'out' },
    category: { type: 'text', max: 100, hideNumbers: true },
    date: { type: 'day', required: true },
    notes: { type: 'text', max: 1000, hideNumbers: true },
  },
  clients: {
    name: { type: 'text', required: true, max: 200 },
    status: { type: 'choice', values: ['lead', 'contacted', 'call', 'quote', 'client', 'lost'], initial: 'lead' },
    contact: { type: 'text', max: 200 },
    value: { type: 'whole', min: 0, initial: 0 },
    notes: { type: 'text', max: 2000 },
  },
  notes: {
    text: { type: 'text', required: true, max: 2000 },
    done: { type: 'yesno', initial: false },
  },
};

const LABELS = {
  title: 'Title', notes: 'Notes', status: 'Status', due: 'Due', focus: 'Focus day', area: 'Area', period: 'Period',
  periodKey: 'Period', target: 'Target', progress: 'Progress', start: 'Starts', description: 'Description', amount: 'Amount',
  type: 'Type', category: 'Category', date: 'Date', name: 'Name', contact: 'Contact', value: 'Value', text: 'Text', done: 'Done',
};

const MAX_WHOLE = 100000000000;

function isDay(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T12:00:00Z');
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function isMoment(text) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(text) && isDay(text.slice(0, 10)) && !isNaN(new Date(text).getTime());
}

// ---------- card and account numbers ----------
// Bank exports often carry them inside the description. Only the last four digits are kept.

const DOTS = '\u2022\u2022\u2022\u2022 ';

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

function ibanIsValid(iban) {
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (let i = 0; i < moved.length; i++) {
    const c = moved[i];
    const value = c >= '0' && c <= '9' ? c : String(c.charCodeAt(0) - 55);
    for (let k = 0; k < value.length; k++) rest = (rest * 10 + Number(value[k])) % 97;
  }
  return rest === 1;
}

function hidePaymentNumbers(text) {
  let out = String(text);
  out = out.replace(/\b[A-Za-z]{2}\d{2}(?: ?[A-Za-z0-9]){11,30}\b/g, (found) => {
    // The match can run into the next word, so shorter readings are tried too.
    const packed = found.replace(/ /g, '').toUpperCase();
    for (let length = packed.length; length >= 15; length--) {
      if (!ibanIsValid(packed.slice(0, length))) continue;
      let seen = 0, end = 0;
      while (seen < length) { if (found[end] !== ' ') seen++; end++; }
      return DOTS + packed.slice(length - 4, length) + found.slice(end);
    }
    return found;
  });
  return out.replace(/\b\d(?:[ -]?\d){12,18}\b/g, (found) => {
    const digits = found.replace(/[ -]/g, '');
    return luhn(digits) ? DOTS + digits.slice(-4) : found;
  });
}

// ---------- checking what comes in ----------
// clean('tasks', input) gives { data, errors }. Unknown fields are dropped, so nobody can slip in an owner or an id.
// With partial = true only the fields that are present are checked: that is an edit.

function cleanField(rule, value) {
  if (rule.type === 'yesno') return { value: value === true || value === 'true' };
  if (rule.type === 'whole') {
    const number = typeof value === 'number' ? value : Number(String(value).trim() || NaN);
    if (!Number.isInteger(number)) return { problem: 'has to be a whole number' };
    if (number < rule.min) return { problem: rule.min === 1 ? 'has to be more than zero' : 'cannot be negative' };
    if (number > MAX_WHOLE) return { problem: 'is too large' };
    return { value: number };
  }
  let text = String(value).trim();
  if (rule.type === 'choice') return rule.values.indexOf(text) >= 0 ? { value: text } : { problem: 'is not one of the options' };
  if (!text) return rule.required ? { problem: 'is missing' } : { value: '' };
  if (rule.type === 'day') return isDay(text) ? { value: text } : { problem: 'is not a valid date' };
  if (rule.type === 'moment') return isMoment(text) ? { value: text } : { problem: 'is not a valid date and time' };
  if (rule.type === 'period') return /^\d{4}-(W\d{2}|\d{2})$/.test(text) ? { value: text } : { problem: 'is not a valid period' };
  if (rule.hideNumbers) text = hidePaymentNumbers(text);
  if (text.length > rule.max) return { problem: 'is longer than ' + rule.max + ' characters' };
  return { value: text };
}

function clean(collection, input, partial) {
  const rules = COLLECTIONS[collection];
  if (!rules) return { data: {}, errors: [{ field: '', message: 'Unknown section.' }] };
  const data = {}, errors = [], source = input || {};
  for (const field in rules) {
    const rule = rules[field];
    const present = Object.prototype.hasOwnProperty.call(source, field) && source[field] !== undefined && source[field] !== null;
    if (!present) {
      if (partial) continue;
      if (rule.required) errors.push({ field: field, message: LABELS[field] + ' is missing.' });
      else data[field] = rule.initial !== undefined ? rule.initial : '';
      continue;
    }
    const result = cleanField(rule, source[field]);
    if (result.problem) errors.push({ field: field, message: LABELS[field] + ' ' + result.problem + '.' });
    else data[field] = result.value;
  }
  if (partial && !errors.length && !Object.keys(data).length) errors.push({ field: '', message: 'Nothing to change.' });
  return { data: data, errors: errors };
}

// ---------- who may do what ----------
// Both partners read everything. Shared things belong to both. Personal things are changed only by their owner.
// Only the owner deletes. Everything else is a proposal.

function canEdit(record, person) { return record.space === 'shared' || record.owner === person; }
function canDelete(record, person) { return record.owner === person; }

function checkProposal(input, from, to, target) {
  if (!COLLECTIONS[input.collection]) return { errors: ['Unknown section.'] };
  if (!to || to === from) return { errors: ['A proposal goes to your partner.'] };
  if (['create', 'update', 'delete'].indexOf(input.action) < 0) return { errors: ['Unknown action.'] };
  const reason = String(input.reason || '').trim().slice(0, 1000);
  if (input.action === 'create') {
    const made = clean(input.collection, input.data, false);
    return { errors: made.errors.map((e) => e.message), data: made.data, reason: reason };
  }
  if (!target) return { errors: ['This item no longer exists.'] };
  if (target.owner !== to) return { errors: ['You can only propose changes to things your partner owns.'] };
  if (input.action === 'delete') return { errors: [], data: {}, reason: reason };
  const edit = clean(input.collection, input.data, true);
  return { errors: edit.errors.map((e) => e.message), data: edit.data, reason: reason };
}

// ---------- words for the activity log ----------

function nameOf(collection, record) {
  const r = record || {};
  return String(r.title || r.name || r.description || r.text || '').slice(0, 120);
}

function changesBetween(collection, before, after) {
  const out = {};
  for (const field in COLLECTIONS[collection]) {
    if (Object.prototype.hasOwnProperty.call(after, field) && String(before[field]) !== String(after[field])) {
      out[field] = { before: before[field], after: after[field] };
    }
  }
  return out;
}

module.exports = { COLLECTIONS, LABELS, clean, canEdit, canDelete, checkProposal, nameOf, changesBetween, hidePaymentNumbers, isDay };
