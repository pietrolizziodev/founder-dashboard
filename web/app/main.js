// Starts the app, keeps the records in memory, draws the page in the address.
import { draw, load } from './template.js';
import { createFormat, dayKey } from './core/format.js';
import { canDelete, canEdit } from './core/rules.js';
import { createDemoStore } from './store/demo.js';
import { openForm } from './ui/form.js';
import { getLocal, setLocal } from './ui/local.js';
import today from './pages/today.js';
import finance from './pages/finance.js';
import clients from './pages/clients.js';
import proposals from './pages/proposals.js';
import partner from './pages/partner.js';
import settings from './pages/settings.js';

const PAGES = { today, finance, clients, proposals, partner, settings };
const LISTS = ['tasks', 'projects', 'goals', 'events', 'transactions', 'clients', 'notes', 'proposals', 'activity'];
const $ = (id) => document.getElementById(id);
const url = (path) => new URL(path, import.meta.url).href;

const app = {
  store: null, me: null, partner: null, people: [], workspace: {}, data: {}, modules: [], states: {}, format: createFormat(),
  get today() { return dayKey(); },
  // Whose is it? side: the half of the mark that is filled. label: the words next to it.
  whose(record) {
    if (record.space === 'shared') return { side: 'ab', label: 'Shared' };
    const person = app.people.find((p) => p.id === record.owner);
    return { side: person?.side || 'a', label: person?.id === app.me.id ? 'You' : person?.name || 'Partner' };
  },
  nameOf: (id) => (id === app.me.id ? 'You' : app.people.find((p) => p.id === id)?.name || 'Someone'),
  sideOf: (id) => app.people.find((p) => p.id === id)?.side || 'a',
  canEdit: (record) => canEdit(record, app.me.id), canDelete: (record) => canDelete(record, app.me.id),
  add: (collection, options = {}) => openForm(app, { collection, ...options }),
  open: (collection, record, options = {}) => openForm(app, { collection, record, ...options }),
  // Runs a change and says what went wrong in plain words.
  async run(work, done) {
    try { const result = await work(); if (done) app.toast(done); return result; } catch (error) { app.toast(error.message || 'Something went wrong. Try again.'); return null; }
  },
  toast(message) { const t = $('toast'); t.textContent = message; t.classList.add('on'); clearTimeout(app.toastTimer); app.toastTimer = setTimeout(() => t.classList.remove('on'), 4200); },
  render, reload, go: (page) => { location.hash = `#/${page}`; }, applyLook,
};

// ---------- light, dark, number format ----------
const darkSystem = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const choice = getLocal('theme', 'system'), dark = choice === 'dark' || (choice === 'system' && darkSystem.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111114' : '#f7f7f9';
  app.dark = dark;
  app.format = createFormat({ currency: app.workspace.currency || 'EUR', locale: getLocal('locale', 'en-GB') });
}
darkSystem.addEventListener('change', () => { applyLook(); render(); });

// ---------- records ----------
async function reload(names = LISTS) {
  if (names.includes('session') || names.includes('workspace')) {
    const session = await app.store.session();
    if (!session) return gate();
    takeSession(session);
    if (names.includes('session')) names = LISTS;
  }
  const lists = names.filter((n) => LISTS.includes(n));
  const results = await Promise.all(lists.map((n) => app.store.list(n)));
  lists.forEach((n, i) => { app.data[n] = results[i]; });
  render();
}
function takeSession({ me, people, workspace }) {
  app.me = me; app.people = people; app.workspace = workspace;
  app.partner = workspace.withPartner === false ? null : people.find((p) => p.id !== me.id) || null;
  applyLook();
}
export const moduleIsOn = (m) => app.workspace.modules?.[m.id] !== false && !(m.partner && !app.partner);

// ---------- address and drawing ----------
function route() {
  const [name, id] = (location.hash.replace(/^#\/?/, '') || 'today').split('/');
  if (name === 'module') { const module = app.modules.find((m) => m.id === id && moduleIsOn(m)); if (module) return { module, key: `module/${id}` }; }
  if (PAGES[name] && (name !== 'partner' || app.partner) && (name !== 'proposals' || app.partner)) return { page: PAGES[name], key: name };
  return { page: PAGES.today, key: 'today' };
}

let queued = false, shown = '';
function render() {
  if (queued || !app.me) return;
  queued = true;
  requestAnimationFrame(async () => {
    queued = false;
    const { page, module, key } = route();
    try {
      draw(await load(url('./pages/nav.html')), navValues(key), $('nav'));
      if (module) showModule(module); else hideModule();
      $('page').hidden = Boolean(module);
      if (page) {
        app.states[key] ??= page.state?.() || {};
        const set = (patch) => { Object.assign(app.states[key], patch); render(); };
        draw(await load(url(`./pages/${key}.html`)), page.view(app, app.states[key], set), $('page'));
      }
      document.title = `${module ? module.name : page.title(app)}, ${app.workspace.name}`;
      if (shown && shown !== key) { scrollTo(0, 0); document.body.classList.remove('more-open'); (module ? $('module') : $('page')).focus({ preventScroll: true }); }
      shown = key;
    } catch (error) { console.error(error); app.toast('This page could not be drawn. Reload to try again.'); }
  });
}
addEventListener('hashchange', render);

function navValues(key) {
  const waiting = (app.data.proposals || []).filter((p) => p.to === app.me.id && p.status === 'pending').length;
  const link = (id, name, icon, count = 0) => ({ id, name, icon, href: `#/${id}`, current: key === id ? 'page' : null, count: count || '' });
  const main = [link('today', 'Today', 'today'), link('finance', 'Finance', 'finance'), link('clients', 'Clients', 'clients')];
  if (app.partner) main.push(link('proposals', 'Proposals', 'proposals', waiting));
  const modules = app.modules.filter(moduleIsOn).map((m) => link(`module/${m.id}`, m.name, m.icon || 'module'));
  const other = app.partner;
  return {
    company: app.workspace.name, main, modules, hasModules: modules.length > 0, demo: app.store.kind === 'demo',
    partnerLink: other ? { ...link('partner', other.name), side: other.side } : null,
    settings: link('settings', 'Settings', 'settings'), me: app.me.name, side: app.me.side,
    other: app.store.kind === 'demo' && other ? other.name : '', switchPerson: () => app.run(async () => { app.states = {}; await app.store.switchPerson(); }, `You are looking at it as ${other?.name}`),
    more: () => document.body.classList.toggle('more-open'), moreOpen: document.body.classList.contains('more-open') ? 'true' : 'false',
  };
}
addEventListener('keydown', (event) => { if (event.key === 'Escape') document.body.classList.remove('more-open'); });
document.addEventListener('click', (event) => { if (document.body.classList.contains('more-open') && !event.target.closest('.side, .tabs')) document.body.classList.remove('more-open'); });

// ---------- modules: other pages, in a frame that exists only while you look at it ----------
export function moduleAddress(module, dark) {
  const address = new URL(module.url, document.baseURI);
  const local = ['localhost', '127.0.0.1'].includes(address.hostname);
  if (address.origin !== location.origin && address.protocol !== 'https:' && !local) throw new Error(`The module ${module.name} needs an https address.`);
  if (module.theme) address.searchParams.set(module.theme.name, module.theme[dark ? 'dark' : 'light']);
  return address.href;
}
function showModule(module) {
  const host = $('module'), src = moduleAddress(module, app.dark);
  if (host.dataset.src !== src) {
    const frame = Object.assign(document.createElement('iframe'), { src, title: module.name, allow: 'fullscreen', referrerPolicy: 'no-referrer' });
    const bar = document.createElement('p');
    const link = Object.assign(document.createElement('a'), { href: src, target: '_blank', rel: 'noopener', textContent: 'Open in its own tab' });
    bar.className = 'module-bar'; bar.append(Object.assign(document.createElement('span'), { textContent: `${module.about || module.name} ` }), link);
    host.replaceChildren(frame, bar); host.dataset.src = src; host.tabIndex = -1;
  }
  host.hidden = false;
}
function hideModule() { const host = $('module'); host.hidden = true; host.replaceChildren(); delete host.dataset.src; }

// ---------- start ----------
async function gate() {
  app.me = null; $('app').hidden = true; $('gate').hidden = false;
  const { showGate } = await import('./ui/gate.js');
  await showGate(app, $('gate'), enter);
}
async function enter() {
  $('gate').hidden = true; $('gate').replaceChildren(); $('app').hidden = false;
  await reload(['session']);
}
async function start() {
  applyLook();
  const config = await fetch(url('../config.json'), { cache: 'no-cache' }).then((r) => r.json());
  app.modules = (config.modules || []).filter((m) => m.id && m.name && m.url);
  app.store = config.backend === 'pocketbase' ? (await import('./store/pocketbase.js')).createPocketBaseStore(url('../')) : createDemoStore();
  app.setupNeeded = Boolean(config.setupNeeded);
  app.store.onChange((names) => { if (app.me || names.includes('session')) reload(names).catch(() => app.toast('The latest changes could not be read. Reload to try again.')); });
  if (await app.store.session()) await enter(); else await gate();
}
start().catch((error) => { console.error(error); $('app').hidden = true; $('gate').hidden = false; $('gate').innerHTML = '<div class="gate"><h1>The dashboard could not start</h1><p>Reload the page. If it happens again, check that all the files were copied to the server.</p></div>'; });
