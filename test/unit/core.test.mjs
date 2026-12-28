import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fingerprint, readTable, toCsv } from '../../web/app/core/csv.js';
import { addDays, addMonths, createFormat, mondayOf, parseAmount, weekKey } from '../../web/app/core/format.js';
import { byCategory, byMonth, change, overdue, periodRange, pipeline, totals } from '../../web/app/core/metrics.js';
import { clean, hidePaymentNumbers } from '../../web/app/core/rules.js';

test('amounts are read the way people write them', () => {
  for (const [text, cents] of [['1.234,56', 123456], ['1,234.56', 123456], ['1 234,5', 123450], ['1234', 123400], ['1.234', 123400], ['1,234', 123400], ['12,5', 1250], ['€ 99', 9900], ['-45.10', -4510], ['\u221245,10', -4510], ['(12.00)', -1200], ["1'234.50", 123450], ['0,07', 7]]) assert.equal(parseAmount(text), cents, text);
  assert.ok(Number.isNaN(parseAmount('abc'))); assert.ok(Number.isNaN(parseAmount(''))); assert.equal(parseAmount('1,200', 0), 1200);
});
test('money is written in the chosen currency and never as minus zero', () => {
  const eur = createFormat(); assert.equal(eur.money(-123456), '\u2212€1,234.56'); assert.equal(eur.moneyRound(-20), '€0');
  const yen = createFormat({ currency: 'JPY' }); assert.match(yen.money(1200), /1,200/); assert.equal(yen.parseAmount('1,200'), 1200);
});
test('days and weeks around the end of the year', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2027-03-28', 1), '2027-03-29'); assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(mondayOf('2027-01-03'), '2026-12-28'); assert.equal(weekKey(new Date(2027, 0, 1)), '2026-W53'); assert.equal(weekKey(new Date(2027, 0, 4)), '2027-W01');
});
test('a period is compared with an equally long one', () => {
  assert.deepEqual(periodRange('month', '2027-03-31'), { from: '2027-03-01', to: '2027-03-31', before: '2027-02-01', beforeTo: '2027-02-28' });
  assert.deepEqual(periodRange('year', '2026-12-28'), { from: '2026-01-01', to: '2026-12-28', before: '2025-01-01', beforeTo: '2025-12-28' });
  assert.equal(change(5, 0), null); assert.equal(change(150, 100), 0.5); assert.equal(change(50, -100), 1.5);
});
const t = (date, type, amount, category = '') => ({ date, type, amount, category });
test('totals, months and categories add up', () => {
  const list = [t('2026-11-02', 'in', 500), t('2026-12-02', 'in', 900), t('2026-12-03', 'out', 300, 'Rent'), t('2026-12-30', 'out', 999, 'Later')];
  assert.deepEqual(totals(list), { income: 1400, spent: 1299, net: 101, count: 4 });
  assert.deepEqual(byMonth(list, 2, '2026-12-28'), [{ month: '2026-11', income: 500, spent: 0 }, { month: '2026-12', income: 900, spent: 300 }]);
  const many = Array.from({ length: 9 }, (_, i) => t('2026-12-01', 'out', 100 - i, `C${i}`)), grouped = byCategory(many, 'out', 6);
  assert.equal(grouped.length, 6); assert.equal(grouped.at(-1).name, '4 others'); assert.equal(grouped.reduce((a, c) => a + c.amount, 0), totals(many).spent);
});
test('late means due before today, still open, and yours or shared', () => {
  const task = (due, status, owner, space = 'personal') => ({ due, status, owner, space });
  assert.equal(overdue([task('2026-12-27', 'todo', 'n'), task('2026-12-28', 'todo', 'n'), task('2026-12-01', 'done', 'n'), task('2026-12-01', 'todo', 'e'), task('2026-12-02', 'doing', 'e', 'shared'), task('', 'todo', 'n')], 'n', '2026-12-28').length, 2);
  assert.equal(pipeline([{ status: 'lead', value: 5 }, { status: 'lead', value: 7 }])[0].value, 12);
});
test('payment numbers are cut, ordinary numbers are not', () => {
  assert.equal(hidePaymentNumbers('Visa 4111-1111-1111-1111'), 'Visa \u2022\u2022\u2022\u2022 1111');
  assert.equal(hidePaymentNumbers('from DE89370400440532013000 thanks'), 'from \u2022\u2022\u2022\u2022 3000 thanks');
  assert.equal(hidePaymentNumbers('SEPA IT60 X054 2811 1010 0000 0123 456 Rossi rent'), 'SEPA \u2022\u2022\u2022\u2022 3456 Rossi rent');
  for (const same of ['Invoice 2026-000123', 'Order 1234567890123', 'Call +44 20 7946 0958', 'Tax code RSSMRA85T10A562S', 'A bill of 12.500,00']) assert.equal(hidePaymentNumbers(same), same);
});
test('unknown fields are dropped and edits check only what they carry', () => {
  assert.deepEqual(clean('tasks', { title: 'A', owner: 'x', created: 'y' }, true).data, { title: 'A' });
  assert.equal(clean('tasks', { constructor: 1 }, true).errors[0].message, 'Nothing to change.'); assert.equal(clean('users', {}, false).errors.length, 1);
});

// The shapes below copy real export formats, with invented rows.
const read = (text) => { const r = readTable('transactions', text); assert.equal(r.problem, ''); return r; };
test('bank export: Italian, semicolons, account name and balance above the headings', () => {
  const { items, skipped } = read('\uFEFFConto;IT60X0542811101000000123456\r\nSaldo;12.430,11\r\n\r\nData operazione;Data valuta;Descrizione operazione;Addebiti;Accrediti\r\n03/12/2026;04/12/2026;"PAGAMENTO POS; BAR ROMA";4,50;\r\n28/11/2026;28/11/2026;BONIFICO DA ROSSI SRL;;1.220,00\r\n;;Saldo finale;;12.430,11\r\n');
  assert.deepEqual(items.map((i) => [i.date, i.type, i.amount, i.description]), [['2026-12-03', 'out', 450, 'PAGAMENTO POS; BAR ROMA'], ['2026-11-28', 'in', 122000, 'BONIFICO DA ROSSI SRL']]); assert.equal(skipped, 1);
});
test('bank export: one signed amount, commas, ISO dates with a time', () => {
  const { items } = read('Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCARD_PAYMENT,Current,2026-12-01 09:12:01,2026-12-02 03:00:00,"Hosting, monthly",-12.99,0.00,EUR,COMPLETED,100.00\nTOPUP,Current,2026-12-03 10:00:00,2026-12-03 10:00:01,Client payment,1500.00,0.00,EUR,COMPLETED,1600.00\n');
  assert.deepEqual(items.map((i) => [i.date, i.type, i.amount]), [['2026-12-02', 'out', 1299], ['2026-12-03', 'in', 150000]]);
});
test('American dates are recognised when a day above 12 gives them away', () => {
  assert.deepEqual(read('Date,Description,Amount\n12/03/2026,A,-1.00\n12/28/2026,B,-2.00\n').items.map((i) => i.date), ['2026-12-03', '2026-12-28']);
  assert.deepEqual(read('Date,Description,Amount\n03/12/2026,A,-1.00\n').items.map((i) => i.date), ['2026-12-03']);
});
test('CRM export: stages in other words, values with symbols', () => {
  const { items } = readTable('clients', 'Deal name,Deal stage,Amount,Email\nHarbour Bakery,Proposal sent,"€ 10,980.00",hello@example.com\nTideway,Closed Lost,,\nNorthgate,Meeting scheduled,500,\n,Lead,1,\n');
  assert.deepEqual(items.map((i) => [i.name, i.status, i.value]), [['Harbour Bakery', 'quote', 1098000], ['Tideway', 'lost', 0], ['Northgate', 'call', 50000]]);
});
test('a file without the right columns says what is missing', () => { assert.match(readTable('transactions', 'a,b\n1,2\n').problem, /date column/); assert.match(readTable('clients', '').problem, /Name or Company/); });
test('an exported file comes back the same, and formulas are disarmed', () => {
  const csv = toCsv([{ date: '2026-12-01', description: '=HYPERLINK("x")', amount: '-12.50' }, { date: '2026-12-02', description: 'Say "hi", twice\nplease', amount: '3.00' }], [['date', 'Date'], ['description', 'Description'], ['amount', 'Amount']]), { items } = read(csv);
  assert.equal(items[0].description[0], "'"); assert.equal(items[0].amount, 1250); assert.equal(items[0].type, 'out'); assert.equal(items[1].description, 'Say "hi", twice\nplease');
  assert.equal(fingerprint(items[1]), fingerprint({ ...items[1], description: 'say hi twice   PLEASE' }));
});
