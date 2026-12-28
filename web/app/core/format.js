// Dates, money and numbers. Days are "2026-12-28" strings, so a day never moves when the time zone does.

const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);
export const fromDay = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const d = fromDay(key); d.setDate(d.getDate() + n); return dayKey(d); };
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
export const mondayOf = (key) => addDays(key, -((fromDay(key).getDay() + 6) % 7));

export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${pad(week)}`;
}

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CAD', 'AUD', 'BRL', 'INR', 'JPY'];
export const LOCALES = [['en-GB', '28 December, 1,234.50'], ['en-US', 'December 28, 1,234.50'], ['de-DE', '28. Dezember, 1.234,50'], ['fr-FR', '28 décembre, 1 234,50'], ['it-IT', '28 dicembre, 1.234,50'], ['es-ES', '28 de diciembre, 1.234,50']];

export function createFormat({ currency = 'EUR', locale = 'en-GB' } = {}) {
  const full = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
  const digits = full.resolvedOptions().maximumFractionDigits;
  const unit = 10 ** digits;
  const round = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
  const short = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const plain = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  const date = (options) => { const f = new Intl.DateTimeFormat(locale, options); return (d) => f.format(typeof d === 'string' ? (d.length === 10 ? fromDay(d) : new Date(d)) : d); };
  const minus = (text) => text.replace(/^-/, '\u2212');
  return {
    currency, locale, digits,
    money: (n) => minus(full.format(n / unit)),
    moneyRound: (n) => minus(round.format(Math.round(n / unit) || 0)),
    moneyShort: (n) => minus(short.format(n / unit)),
    signed: (n) => (n > 0 ? '+' : '') + minus(full.format(n / unit)),
    amountInput: (n) => plain.format(n / unit),
    longDay: date({ weekday: 'long', day: 'numeric', month: 'long' }),
    day: date({ day: 'numeric', month: 'short' }),
    dayYear: date({ day: 'numeric', month: 'short', year: 'numeric' }),
    weekday: date({ weekday: 'short' }),
    dayNumber: (key) => String(Number(key.slice(8))),
    time: date({ hour: '2-digit', minute: '2-digit' }),
    month: (m) => date({ month: 'long' })(m + '-01'),
    monthShort: (m) => date({ month: 'short' })(m + '-01'),
    monthYear: (m) => date({ month: 'long', year: 'numeric' })(m + '-01'),
    percent: (n) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(n),
    parseAmount: (text) => parseAmount(text, digits),
  };
}

// "1.234,56", "1,234.56", "1 234.5" and "1234" all work. The last mark followed by one or two digits is the decimal one.
export function parseAmount(text, digits = 2) {
  let s = String(text ?? '').replace(/[^\d.,'\-\u2212()]/g, '').replace(/'/g, '');
  const negative = /^[-\u2212(]/.test(s);
  s = s.replace(/[-\u2212()]/g, '');
  if (!/\d/.test(s)) return NaN;
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const tail = s.length - last - 1;
  s = last >= 0 && digits > 0 && tail >= 1 && tail <= 2
    ? s.slice(0, last).replace(/[.,]/g, '') + '.' + s.slice(last + 1)
    : s.replace(/[.,]/g, '');
  const n = Math.round(Number(s) * 10 ** digits);
  return negative ? -n : n;
}

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
