// Fennmoor, an invented workshop that builds electric cargo bikes, and its two invented founders.
// Everything is placed around "today", so the demo never looks abandoned. The same day always gives the same data.
import { nameOf } from './rules.js';
import { addDays, addMonths, dayKey, mondayOf, weekKey } from './format.js';

export const PEOPLE = [
  { id: 'nora00000000000', name: 'Nora', email: 'nora@example.com', side: 'a' },
  { id: 'elias0000000000', name: 'Elias', email: 'elias@example.com', side: 'b' },
];
const [NORA, ELIAS] = PEOPLE.map((p) => p.id);

// Small repeatable random numbers (mulberry32): real randomness would change the demo at every visit.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoData(now = new Date()) {
  const today = dayKey(now), month = today.slice(0, 7), monday = mondayOf(today);
  let serial = 0;
  const id = (kind) => (kind + String(++serial).padStart(12, '0')).slice(0, 15);
  const at = (day, time = '09:00') => { const [h, m] = time.split(':').map(Number); const d = new Date(`${day}T00:00:00`); d.setHours(h, m); return d.toISOString(); };
  const make = (kind, owner, space, fields, day = addDays(today, -3), time = '10:00') => ({ id: id(kind), owner, space, ...fields, created: at(day, time), updated: at(day, time) });

  // ---------- two years of transactions ----------
  const transactions = [];
  const add = (day, owner, space, type, amount, description, category, notes = '') => {
    if (day <= today) transactions.push(make('trx', owner, space, { description, amount, type, category, date: day, notes }, day, '17:30'));
  };
  const SEASON = [0.62, 0.7, 1.05, 1.3, 1.42, 1.32, 1.12, 0.86, 1.1, 0.96, 0.8, 0.9];
  const BIKES = [['Heron', 549000], ['Heron Long', 619000], ['Wren', 389000], ['Bittern', 745000]];
  const BUYERS = ['a family in Leeds', 'the Harbour Bakery', 'a plumber in Hull', 'Green Lane Nursery', 'a florist', 'a school run', 'a joiner', 'a dog walker', 'a photographer', 'a coffee cart', 'a window cleaner', 'the parish library'];
  const FLEETS = ['Tideway Couriers', 'Northgate Parcels', 'the city gardeners', 'Mill Street Laundry'];
  for (let back = 23; back >= 0; back--) {
    const m = addMonths(month, -back), index = Number(m.slice(5)) - 1, pick = random(Number(m.replace('-', '')));
    const day = (n) => `${m}-${String(n).padStart(2, '0')}`;
    const growth = 0.74 + (23 - back) * 0.015;
    const sales = Math.max(2, Math.round(5.2 * SEASON[index] * growth + pick()));
    for (let i = 0; i < sales; i++) {
      const [name, price] = BIKES[Math.floor(pick() * BIKES.length)];
      add(day(1 + Math.floor((i ? i + pick() * 0.8 : 0) * 27 / sales)), pick() < 0.55 ? ELIAS : NORA, 'shared', 'in', price, `${name} for ${BUYERS[Math.floor(pick() * BUYERS.length)]}`, 'Bikes');
    }
    if (back % 3 === 1) add(day(12), ELIAS, 'shared', 'in', 1640000 + Math.round(pick() * 60) * 10000, `Fleet order, ${FLEETS[Math.floor(pick() * FLEETS.length)]}`, 'Fleet', 'Half on order, half on delivery');
    add(day(18), ELIAS, 'shared', 'in', 42000 + Math.round(pick() * 90) * 1000, 'Servicing and repairs', 'Service');
    add(day(1), NORA, 'shared', 'out', 185000, 'Workshop rent', 'Rent');
    add(day(27), NORA, 'shared', 'out', 1180000 + Math.round((growth - 0.74) * 900) * 1000, 'Wages', 'Wages');
    add(day(4), ELIAS, 'shared', 'out', Math.round(sales * 78000 * (0.9 + pick() * 0.2) / 100) * 100, 'Battery packs and motors', 'Parts');
    add(day(9), ELIAS, 'shared', 'out', Math.round(sales * 41000 * (0.9 + pick() * 0.2) / 100) * 100, 'Steel tube and fork blades', 'Parts');
    add(day(15), NORA, 'shared', 'out', 9800 + Math.round(pick() * 40) * 100, 'Electricity', 'Workshop');
    add(day(20), NORA, 'shared', 'out', 24000 + Math.round(pick() * 60) * 1000, pick() < 0.5 ? 'Product photos' : 'Stand at a street market', 'Marketing');
    add(day(6), NORA, 'shared', 'out', 14900, 'Design software', 'Software');
    if (back % 6 === 2) add(day(22), NORA, 'shared', 'out', 168000, 'Insurance, half year', 'Insurance');
    add(day(10), NORA, 'personal', 'out', 5200 + Math.round(pick() * 50) * 100, 'Train to a customer', 'Travel');
    add(day(16), ELIAS, 'personal', 'out', 3800 + Math.round(pick() * 70) * 100, 'Hand tools', 'Tools');
    if (back % 4 === 0) add(day(8), NORA, 'personal', 'in', 60000, 'Talk at a design school', 'Talks');
  }

  // ---------- today ----------
  const task = (owner, space, title, extra = {}, day) => make('tsk', owner, space, { title, notes: '', status: 'todo', due: '', focus: '', ...extra }, day);
  const tasks = [
    task(NORA, 'personal', 'Call the Harbour Bakery about the second Heron', { focus: today, due: today }),
    task(NORA, 'personal', 'Choose the photo for the spring page', { focus: today, status: 'done' }),
    task(NORA, 'shared', 'Send the quote to Tideway Couriers', { focus: today, due: addDays(today, 1) }),
    task(NORA, 'shared', 'Renew the liability insurance', { due: addDays(today, -4), notes: 'The broker needs last year\u2019s turnover.' }, addDays(today, -20)),
    task(NORA, 'personal', 'Reply to the design school', { due: addDays(today, 6) }),
    task(ELIAS, 'personal', 'Redo the brake test with a full box', { focus: today, status: 'doing' }),
    task(ELIAS, 'personal', 'Order bearings for the next eight frames', { due: addDays(today, -2) }, addDays(today, -9)),
    task(ELIAS, 'shared', 'Book the van for the fleet delivery', { due: addDays(today, 3) }),
    task(ELIAS, 'personal', 'Write the service checklist', { due: addDays(today, 9) }),
  ];
  const project = (owner, space, title, area, status, day) => make('prj', owner, space, { title, area, status }, day);
  const projects = [
    project(NORA, 'shared', 'Spring launch', 'Marketing', 'doing', addDays(today, -34)),
    project(ELIAS, 'shared', 'Lighter fork for the Wren', 'Engineering', 'blocked', addDays(today, -61)),
    project(NORA, 'shared', 'Fleet service contract', 'Customers', 'doing', addDays(today, -18)),
    project(ELIAS, 'personal', 'Second jig for the frames', 'Workshop', 'todo', addDays(today, -12)),
    project(NORA, 'personal', 'Shop window', 'Showroom', 'paused', addDays(today, -40)),
    project(NORA, 'shared', 'New battery supplier', 'Parts', 'done', addDays(today, -90)),
  ];
  const goal = (owner, space, title, period, target, progress) => make('gol', owner, space, { title, period, periodKey: period === 'week' ? weekKey(now) : month, target, progress }, monday);
  const goals = [
    goal(NORA, 'shared', 'Bikes delivered', 'month', 8, 5),
    goal(NORA, 'personal', 'Shops visited', 'month', 6, 4),
    goal(NORA, 'personal', 'Follow-up calls', 'week', 5, 2),
    goal(ELIAS, 'personal', 'Frames welded', 'week', 4, 3),
    goal(ELIAS, 'shared', 'Repairs under a week', 'month', 12, 9),
  ];
  const event = (owner, space, title, day, time, notes = '') => make('evt', owner, space, { title, start: at(day, time), notes }, addDays(monday, -2));
  const events = [
    event(NORA, 'shared', 'Week plan', monday, '09:00'),
    event(ELIAS, 'personal', 'Welding, two frames', addDays(monday, 1), '08:30'),
    event(NORA, 'shared', 'Test ride, Green Lane Nursery', addDays(monday, 2), '14:00'),
    event(NORA, 'personal', 'Photos at the river', addDays(monday, 3), '11:00'),
    event(ELIAS, 'shared', 'Supplier call, batteries', addDays(monday, 3), '15:30'),
    event(ELIAS, 'shared', 'Fleet handover, Tideway', addDays(monday, 4), '10:00'),
    event(NORA, 'personal', 'Street market', addDays(monday, 5), '09:30'),
    event(NORA, 'shared', 'Week plan', addDays(monday, 7), '09:00'),
  ];
  const client = (owner, name, status, value, contact, notes, days) => make('cli', owner, 'shared', { name, status, value, contact, notes }, addDays(today, -days));
  const clients = [
    client(NORA, 'Tideway Couriers', 'quote', 2235000, 'Fleet desk', 'Three Bitterns, wants a service contract with them.', 1),
    client(NORA, 'Harbour Bakery', 'client', 1098000, 'The owner', 'Second Heron after the summer.', 2),
    client(ELIAS, 'Northgate Parcels', 'call', 2980000, 'Operations', 'Trial week in the old town.', 3),
    client(NORA, 'Green Lane Nursery', 'call', 619000, 'Reception', 'Needs seats for four children.', 4),
    client(ELIAS, 'Mill Street Laundry', 'client', 745000, 'The manager', '', 11),
    client(NORA, 'City gardeners', 'contacted', 4470000, 'Procurement', 'The tender opens next quarter.', 6),
    client(ELIAS, 'Coldwell Joinery', 'contacted', 745000, 'Workshop', '', 8),
    client(NORA, 'The parish library', 'lead', 389000, '', 'Asked at the street market.', 5),
    client(NORA, 'Saltmarsh Coffee', 'lead', 549000, '', '', 9),
    client(ELIAS, 'Bright Windows', 'lead', 389000, '', '', 13),
    client(NORA, 'Orchard Deliveries', 'lost', 1490000, 'Logistics', 'Chose vans. Ask again next year.', 30),
    client(ELIAS, 'Quayside Flowers', 'client', 549000, 'The owner', '', 44),
  ];
  const notes = [
    make('nte', NORA, 'personal', { text: 'Ask the nursery if a rain cover matters more than a third seat', done: false }, addDays(today, -1), '18:10'),
    make('nte', ELIAS, 'personal', { text: 'The Wren stand scratches the paint', done: false }, addDays(today, -1), '16:40'),
  ];

  // ---------- proposals and activity ----------
  const proposal = (from, to, collection, action, target, data, reason, status, day, time, note = '') => ({ id: id('prp'), from, to, collection, action, targetId: target ? target.id : '', targetName: nameOf(collection, target || data), data, reason, status, note, created: at(day, time), updated: at(day, time) });
  const yesterday = addDays(today, -1);
  const proposals = [
    proposal(ELIAS, NORA, 'tasks', 'update', tasks[4], { due: addDays(today, 2) }, 'They print the programme on that day.', 'pending', yesterday, '17:45'),
    proposal(ELIAS, NORA, 'goals', 'update', goals[2], { target: 8 }, 'Three leads came in from the market.', 'pending', yesterday, '18:20'),
    proposal(NORA, ELIAS, 'tasks', 'create', null, { title: 'Weigh the new fork', notes: '', status: 'todo', due: addDays(today, 5), focus: '' }, 'I need the number for the spring page.', 'pending', yesterday, '12:05'),
    proposal(NORA, ELIAS, 'projects', 'update', projects[3], { status: 'todo' }, 'We agreed to wait for the first jig.', 'accepted', addDays(today, -5), '09:40', 'Fine, after the fleet order.'),
    proposal(ELIAS, NORA, 'events', 'create', null, { title: 'Visit to the paint shop', start: at(addDays(today, -6), '10:00'), notes: '' }, '', 'declined', addDays(today, -8), '16:00', 'I am away that week.'),
  ];
  const activity = [];
  const log = (actor, collection, record, action, day, time, changes = {}) => activity.push({ id: id('act'), actor, collection, recordId: record.id, action, name: record.title || record.name || record.description || record.text || record.targetName || '', changes, created: at(day, time) });
  for (const t of transactions.slice(-6)) log(t.owner, 'transactions', t, 'create', t.date, '17:30');
  log(ELIAS, 'proposals', proposals[0], 'propose', yesterday, '17:45');
  log(ELIAS, 'proposals', proposals[1], 'propose', yesterday, '18:20');
  log(NORA, 'proposals', proposals[2], 'propose', yesterday, '12:05');
  log(NORA, 'clients', clients[0], 'update', yesterday, '11:30', { status: { before: 'call', after: 'quote' } });
  log(ELIAS, 'projects', projects[1], 'update', addDays(today, -2), '15:10', { status: { before: 'doing', after: 'blocked' } });
  log(ELIAS, 'projects', projects[3], 'accept', addDays(today, -5), '10:15', { status: { before: 'doing', after: 'todo' } });
  log(NORA, 'proposals', proposals[4], 'decline', addDays(today, -8), '16:30');
  activity.sort((a, b) => (a.created < b.created ? 1 : -1));

  return { tasks, projects, goals, events, transactions, clients, notes, proposals, activity };
}
