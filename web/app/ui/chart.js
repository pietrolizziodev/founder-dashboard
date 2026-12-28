// Money in goes up, money out goes down, from the same line and on the same scale. The short dark mark is what is left.
import { listen } from '../template.js';

const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; };
const niceStep = (max) => { const rough = max / 2, power = 10 ** Math.floor(Math.log10(rough || 1)); return [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) || power; };

export function monthChart(months, format) {
  const top = Math.max(1, ...months.map((m) => m.income)), bottom = Math.max(1, ...months.map((m) => m.spent));
  const step = niceStep(Math.max(top, bottom)), up = Math.ceil(top / step) * step, down = Math.ceil(bottom / step) * step, span = up + down;
  const y = (value) => ((up - value) / span) * 100;
  const chart = el('figure', 'chart');
  const plot = el('div', 'plot'), lines = el('div', 'lines');
  for (let v = up; v >= -down; v -= step) {
    const line = el('div', v === 0 ? 'line zero' : 'line'); line.style.top = `${y(v)}%`;
    line.append(el('span', '', v === 0 ? '0' : format.moneyShort(v))); lines.append(line);
  }
  const columns = el('div', 'columns'), tip = el('div', 'tip'); tip.hidden = true;
  // The page may keep an older copy of these elements when it is drawn again, so the box is looked up from the column.
  const boxOf = (event) => event.currentTarget.closest('.plot').querySelector('.tip');
  const show = (i, tip) => {
    const m = months[i];
    const row = (name, kind, value) => { const p = el('p'); p.append(el('i', kind), el('span', '', name), el('b', '', format.moneyRound(value))); return p; };
    tip.replaceChildren(el('strong', '', format.monthYear(m.month)), row('In', 'in', m.income), row('Out', 'out', m.spent), row('Left', 'left', m.income - m.spent));
    tip.style.left = `${((i + 0.5) / months.length) * 100}%`; tip.dataset.side = i > months.length / 2 ? 'left' : 'right'; tip.hidden = false;
  };
  months.forEach((m, i) => {
    const net = m.income - m.spent, column = el('button', 'column'); column.type = 'button';
    column.setAttribute('aria-label', `${format.monthYear(m.month)}: in ${format.moneyRound(m.income)}, out ${format.moneyRound(m.spent)}, left ${format.moneyRound(net)}`);
    const bar = (kind, from, to) => { const b = el('i', `bar ${kind}`); b.style.top = `${y(from)}%`; b.style.height = `${y(to) - y(from)}%`; return b; };
    if (m.income) column.append(bar('in', m.income, 0));
    if (m.spent) column.append(bar('out', 0, -m.spent));
    if (m.income || m.spent) { const mark = el('i', 'net'); mark.style.top = `${y(net)}%`; column.append(mark); }
    column.append(el('span', i === months.length - 1 ? 'name now' : 'name', format.monthShort(m.month)));
    for (const type of ['pointerenter', 'focus']) listen(column, type, (event) => show(i, boxOf(event)));
    for (const type of ['pointerleave', 'blur']) listen(column, type, (event) => { boxOf(event).hidden = true; });
    columns.append(column);
  });
  plot.append(lines, columns, tip); chart.append(plot);
  const legend = el('figcaption', 'legend');
  for (const [kind, name] of [['in', 'Money in'], ['out', 'Money out'], ['left', 'What is left']]) { const item = el('span'); item.append(el('i', kind), name); legend.append(item); }
  chart.append(legend);
  return chart;
}
