// Reads the CSV files that banks, spreadsheets and CRMs export: comma, semicolon or tab, quotes, any column order.
import { parseAmount } from './format.js';

export function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const mark = separatorOf(source);
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === mark) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function separatorOf(text) {
  const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 12);
  const score = (mark) => lines.reduce((sum, line) => sum + line.replace(/"[^"]*"/g, '').split(mark).length - 1, 0);
  return [';', '\t', ','].map((m) => [m, score(m)]).sort((a, b) => b[1] - a[1])[0][0];
}

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Column names seen in real exports, in English, Italian, German, French and Spanish.
const NAMES = {
  transactions: {
    date: ['date', 'booking date', 'transaction date', 'completed date', 'started date', 'value date', 'data', 'data operazione', 'data contabile', 'data valuta', 'buchungstag', 'datum', 'fecha', 'date operation'],
    description: ['description', 'details', 'payee', 'name', 'counterparty', 'transaction', 'memo', 'descrizione', 'causale', 'descrizione operazione', 'verwendungszweck', 'libelle', 'concepto'],
    amount: ['amount', 'importo', 'betrag', 'montant', 'importe', 'amount eur', 'value', 'net amount'],
    income: ['money in', 'paid in', 'credit', 'entrate', 'accrediti', 'avere', 'in'],
    spent: ['money out', 'paid out', 'debit', 'uscite', 'addebiti', 'dare', 'out'],
    type: ['direction', 'in out', 'type'],
    category: ['category', 'categoria', 'kategorie', 'categorie'],
    notes: ['notes', 'note', 'reference', 'payment reference'],
  },
  clients: {
    name: ['name', 'company', 'company name', 'client', 'customer', 'account name', 'deal name', 'nome', 'azienda', 'cliente', 'ragione sociale'],
    status: ['status', 'stage', 'deal stage', 'lead status', 'stato', 'fase'],
    contact: ['contact', 'email', 'e mail', 'contact person', 'phone', 'contatto', 'telefono'],
    value: ['value', 'deal value', 'amount', 'valore', 'importo'],
    notes: ['notes', 'note', 'comments', 'description'],
  },
};

const STAGE_WORDS = [
  ['lost', /lost|closed lost|perso|dead|unqualified/], ['client', /won|client|customer|active|cliente/], ['quote', /quote|proposal|offer|negotiat|preventivo|contract/],
  ['call', /call|meeting|demo|appointment/], ['contacted', /contacted|open|in progress|contattat|attempted|connected/],
];

export function readDay(text, dayFirst = true) {
  const s = String(text).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return join(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})\b/);
  if (!m) return '';
  const year = m[3].length === 2 ? '20' + m[3] : m[3];
  return dayFirst ? join(year, m[2], m[1]) : join(year, m[1], m[2]);
}
const join = (y, m, d) => (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '');

// 03/12 can be March or December. One value above 12 in the file settles it; with none, the day comes first.
export function dayComesFirst(values) {
  for (const v of values) {
    const m = String(v).trim().match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ]\d{2,4}/);
    if (!m) continue;
    if (Number(m[1]) > 12) return true;
    if (Number(m[2]) > 12) return false;
  }
  return true;
}

// Finds the heading row: some banks put the account name and a balance above it.
export function readTable(collection, text, { digits = 2 } = {}) {
  const rows = parseCsv(text), names = NAMES[collection];
  const need = collection === 'clients' ? (c) => c.name >= 0 : (c) => c.date >= 0 && c.description >= 0 && (c.amount >= 0 || c.income >= 0 || c.spent >= 0);
  let columns = null, start = 0;
  for (let i = 0; i < Math.min(rows.length, 25) && !columns; i++) {
    const heads = rows[i].map(plain), found = {};
    for (const field in names) found[field] = names[field].map((n) => heads.indexOf(n)).find((k) => k >= 0) ?? -1;
    if (need(found)) { columns = found; start = i + 1; }
  }
  if (!columns) {
    return { items: [], skipped: 0, problem: collection === 'clients' ? 'No column called Name or Company was found.' : 'The file needs a date column, a description column and an amount column.' };
  }
  const body = rows.slice(start), cell = (row, field) => (columns[field] >= 0 ? row[columns[field]] || '' : '');
  const items = [];
  let skipped = 0;
  const first = collection === 'transactions' && dayComesFirst(body.map((r) => cell(r, 'date')));
  for (const row of body) {
    if (collection === 'clients') {
      const name = cell(row, 'name');
      if (!name) { skipped++; continue; }
      const word = plain(cell(row, 'status'));
      const value = parseAmount(cell(row, 'value'), digits);
      items.push({ name: name.slice(0, 200), status: (STAGE_WORDS.find(([, test]) => test.test(word)) || ['lead'])[0], contact: cell(row, 'contact').slice(0, 200), value: value > 0 ? value : 0, notes: cell(row, 'notes').slice(0, 2000) });
      continue;
    }
    const date = readDay(cell(row, 'date'), first);
    let amount = parseAmount(cell(row, 'amount'), digits), type = amount < 0 ? 'out' : 'in';
    if (columns.amount < 0 || Number.isNaN(amount)) {
      const income = Math.abs(parseAmount(cell(row, 'income'), digits)) || 0, spent = Math.abs(parseAmount(cell(row, 'spent'), digits)) || 0;
      amount = income || spent; type = income ? 'in' : 'out';
    } else if (/^(out|debit|expense|uscita|spesa|d)$/.test(plain(cell(row, 'type')))) type = 'out';
    amount = Math.abs(amount);
    const description = cell(row, 'description') || cell(row, 'notes');
    if (!date || !amount || !description) { skipped++; continue; }
    items.push({ date, description: description.slice(0, 300), amount, type, category: cell(row, 'category').slice(0, 100), notes: cell(row, 'description') ? cell(row, 'notes').slice(0, 1000) : '' });
  }
  return { items, skipped, problem: items.length ? '' : 'No row could be read.' };
}

// The same row imported twice is recognised by day, amount, direction and description.
export const fingerprint = (t) => [t.date, t.amount, t.type, plain(t.description)].join('|');

export function toCsv(rows, columns) {
  // A cell that starts with = + - @ would run as a formula in a spreadsheet, so it gets a quote in front.
  const safe = (v) => { const s = String(v ?? ''); const guarded = /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? "'" + s : s; return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded; };
  return [columns.map(([, head]) => safe(head)), ...rows.map((r) => columns.map(([field]) => safe(r[field])))].map((r) => r.join(',')).join('\r\n') + '\r\n';
}
