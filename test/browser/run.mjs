// Opens the dashboard in Chrome and uses it: npm run test:browser
// It covers the demo, a phone, the dashboard inside another page, the modules, and two people on a real server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from '../../scripts/serve.mjs';

const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/google/chrome/chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, args: process.env.CI || process.getuid?.() === 0 ? ['--no-sandbox'] : [] });
const site = await serve({ port: 0 }), only = process.argv[2];
let good = 0, bad = 0;

async function check(name, options, work) {
  if (only && !name.includes(only)) return;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', ...options }), page = await context.newPage(), problems = [];
  const watch = (p, who = '') => { p.on('pageerror', (e) => problems.push(who + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/status of (400|401|403|404)/.test(m.text())) problems.push(who + m.text()); }); return p; };
  page.setDefaultTimeout(8000);
  try { await work(watch(page), context, watch); assert.deepEqual(problems, []); good++; console.log(`ok    ${name}`); } catch (error) { bad++; console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 8).join('\n      ')}`); } finally { await context.close(); }
}
const open = async (page, path = 'today', base = site.url) => { await page.goto(`${base}#/${path}`); await page.locator('#page h1, #module iframe').first().waitFor(); };
const go = (page, name) => page.locator('.side').getByRole('link', { name, exact: false }).first().click();
const noSideScroll = async (page, where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} scrolls sideways`);
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PAGES = ['today', 'finance', 'clients', 'proposals', 'partner', 'settings'];

await check('every page opens, in both themes, without scrolling sideways', {}, async (page) => {
  for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); for (const p of PAGES) { await open(page, p); await noSideScroll(page, p); } }
});
for (const width of [320, 390, 768, 1024]) {
  await check(`every page fits ${width} pixels`, { ...phone, viewport: { width, height: 800 } }, async (page) => { for (const p of PAGES) { await open(page, p); await page.waitForTimeout(80); await noSideScroll(page, p); } });
  await check(`the names in a proposal stay whole at ${width} pixels`, { ...phone, viewport: { width, height: 800 } }, async (page) => {
    await open(page, 'proposals'); await page.waitForSelector('.diff th');
    const split = await page.evaluate(() => [...document.querySelectorAll('.diff th')].flatMap((cell) => {
      const text = cell.firstChild, range = document.createRange();
      return [...text.data.matchAll(/\S+/g)].filter((word) => { range.setStart(text, word.index); range.setEnd(text, word.index + word[0].length); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1; }).map((word) => word[0]);
    }));
    assert.deepEqual(split, []);
  });
}
await check('text is readable: contrast of every visible text, light and dark', {}, async (page) => {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const p of PAGES) {
      await open(page, p);
      const low = await page.evaluate(() => {
        const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const rgba = (c) => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); const d = paint.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const light = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const behind = (e) => { for (; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
        const out = new Set(), walk = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const e = walk.currentNode.parentElement; if (!walk.currentNode.nodeValue.trim() || !e.checkVisibility() || e.closest('.hidden, option')) continue;
          const a = light(rgba(getComputedStyle(e).color)), b = light(behind(e)), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 4.5) out.add(`${walk.currentNode.nodeValue.trim().slice(0, 30)} ${ratio.toFixed(2)}`);
        }
        return [...out];
      });
      assert.deepEqual(low, [], `${p} ${scheme}`);
    }
  }
});
await check('add a task, tick it, reload: it is still there', {}, async (page) => {
  await open(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.getByRole('button', { name: 'Task', exact: true }).click();
  await page.getByRole('button', { name: 'Add task' }).click(); assert.match(await page.locator('.form-problem').innerText(), /Title is missing/);
  await page.getByLabel('What has to be done').fill('Buy <b>bolts</b> & nuts'); await page.keyboard.press('Enter');
  const box = page.getByLabel('Buy <b>bolts</b> & nuts', { exact: true }); await box.waitFor(); await box.check();
  await page.reload(); await box.waitFor(); assert.equal(await box.isChecked(), true);
});
await check('add an expense: the figures move by exactly that amount', {}, async (page) => {
  await open(page, 'finance');
  const out = async () => Number((await page.locator('.money dd').nth(3).innerText()).replace(/[^\d]/g, '')), before = await out();
  await page.getByRole('button', { name: 'Add transaction' }).click(); await page.getByLabel('Direction').selectOption('out'); await page.getByLabel(/^Amount/).fill('1.234,00'); await page.getByLabel('Description').fill('Paint, card 4111 1111 1111 1111');
  await page.locator('dialog').getByRole('button', { name: 'Add transaction' }).click(); await page.locator('dialog').waitFor({ state: 'detached' });
  await page.waitForFunction((n) => Number(document.querySelectorAll('.money dd')[3].innerText.replace(/[^\d]/g, '')) === n, before + 1234);
  assert.match(await page.locator('.list tbody tr').first().innerText(), /•••• 1111/);
  await page.getByLabel('Search').fill('paint'); await page.waitForFunction(() => document.querySelectorAll('.list tbody tr').length === 1);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-search', 'the cursor stays in the search field');
});
await check('the chart shows the figures of a month, also after the page is drawn again', {}, async (page) => {
  await open(page, 'finance');
  for (const period of ['', '12 months', 'All']) {
    if (period) await page.getByRole('button', { name: period, exact: true }).click();
    const month = page.locator('.column').nth(4); await month.hover(); await page.locator('.tip').waitFor();
    const [label, box] = [await month.getAttribute('aria-label'), await page.locator('.tip').innerText()]; for (const amount of label.match(/[\u2212]?€[\d,]*\d/g)) assert.ok(box.includes(amount), `${amount} in ${box}`);
    await page.mouse.move(5, 5); await page.locator('.tip').waitFor({ state: 'hidden' });
  }
});
await check('a proposal goes from one partner to the other and back', {}, async (page) => {
  await open(page, 'partner');
  await page.getByRole('button', { name: /Write the service checklist/ }).click(); await page.getByLabel('Due').fill('2030-01-15'); await page.getByLabel('Why (optional)').fill('The fair moved'); await page.getByRole('button', { name: 'Send proposal' }).click();
  await page.getByRole('button', { name: 'Look as Elias' }).click(); await page.locator('.brand').click(); await go(page, 'Proposals');
  const card = page.locator('.proposal', { hasText: 'Write the service checklist' }); assert.match(await card.innerText(), /15 Jan 2030/); assert.match(await card.innerText(), /The fair moved/);
  await card.getByRole('textbox').fill('Good idea'); await card.getByRole('button', { name: 'Accept' }).click(); await card.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Look as Nora' }).click(); await page.getByText('Good idea').waitFor();
});
await check('import a bank file twice: the second time nothing is new', {}, async (page) => {
  await open(page, 'settings');
  const file = { name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from('Data operazione;Descrizione;Importo\r\n03/12/2026;Caff\u00e8 e cornetto;-4,50\r\n04/12/2026;Bonifico Rossi;1.220,00\r\n', 'latin1') };
  await page.locator('#csv-transactions').setInputFiles(file); await page.getByText('2 new transactions in export.csv').waitFor(); assert.match(await page.locator('.preview').innerText(), /Caffè e cornetto/);
  await page.getByRole('button', { name: 'Import 2 transactions' }).click(); await page.locator('.preview').waitFor({ state: 'detached' });
  await page.locator('#csv-transactions').setInputFiles(file); await page.getByText('Nothing new in export.csv').waitFor();
});
await check('settings: a module off, no partner, another currency, dark', {}, async (page) => {
  await open(page, 'settings');
  await page.getByLabel(/Live globe/).uncheck(); await page.locator('.side').getByText('Live globe').waitFor({ state: 'detached' });
  await page.getByLabel(/I work with a partner/).uncheck(); await page.locator('.side').getByText('Proposals').waitFor({ state: 'detached' }); assert.equal(await page.locator('.side').getByText('Shared brain').count(), 0);
  await page.getByLabel('Currency').selectOption('USD'); await page.getByRole('button', { name: 'Save company' }).click(); await page.getByRole('button', { name: 'Dark' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await go(page, 'Finance'); await page.waitForFunction(() => /^[^€]*\$/.test(document.querySelector('.money dd')?.innerText || ''));
  await page.goto(`${site.url}#/proposals`); await page.getByRole('heading', { name: 'Do today' }).waitFor(); // a hidden page leads to Today
});
await check('keyboard: focus is visible, the dialog gives it back, Escape closes', {}, async (page) => {
  await open(page, 'clients'); const add = page.getByRole('button', { name: 'Add client' }); await add.focus(); await page.keyboard.press('Enter'); await page.locator('dialog').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-name'); await page.keyboard.press('Escape'); await page.locator('dialog').waitFor({ state: 'detached' }); assert.equal(await add.evaluate((b) => b === document.activeElement), true);
});
await check('phone: the More menu reaches every page', phone, async (page) => {
  await open(page); await page.getByRole('button', { name: 'More', exact: true }).click(); await page.locator('.side').getByRole('link', { name: 'Settings' }).click(); await page.getByRole('heading', { name: 'Settings' }).waitFor(); assert.equal(await page.locator('.side').isVisible(), false);
  const small = await page.evaluate(() => [...document.querySelectorAll('.tabs a, .tabs button, #page .button')].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44).length); assert.equal(small, 0, 'targets of at least 44 pixels');
});
await check('modules load in their frame and leave when you go', {}, async (page) => {
  await open(page);
  for (const [name, text] of [['Agent office', 'Directory'], ['Second brain', 'Find a note'], ['Shared brain', 'Nora']]) {
    await go(page, name); const frame = page.frameLocator('#module iframe');
    if (text === 'Find a note') await frame.getByPlaceholder(text).waitFor(); else await frame.getByText(text).first().waitFor();
    assert.equal(await page.locator('iframe').count(), 1);
  }
  await go(page, 'Today'); await page.locator('#page h1').waitFor(); assert.equal(await page.locator('iframe').count(), 0);
});
await check('inside a page of another site', {}, async (page) => {
  const outside = createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(`<h1>Intranet</h1><iframe src="${site.url}#/finance" style="width:900px;height:600px;border:0"></iframe>`)); await new Promise((r) => outside.listen(0, '127.0.0.1', r));
  try { await page.goto(`http://localhost:${outside.address().port}/`); const frame = page.frameLocator('iframe'); await frame.getByRole('heading', { name: 'Finance' }).waitFor(); await frame.getByRole('button', { name: '12 months' }).click(); await frame.getByText('Left in 12 months').waitFor(); await frame.locator('.side').getByRole('link', { name: 'Second brain' }).click(); await frame.frameLocator('#module iframe').getByPlaceholder('Find a note').waitFor(); } finally { outside.close(); }
});
await check('a browser that refuses storage still works', {}, async (page) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } })); await open(page, 'settings'); await page.getByRole('button', { name: 'Dark' }).click(); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
});
await check('a large real-sized company stays quick', {}, async (page) => {
  await open(page, 'settings');
  const rows = Array.from({ length: 4000 }, (_, i) => `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')},Row ${i} with a rather long description of what was bought,${i % 3 ? '-' : ''}${10 + i}.00`);
  await page.locator('#csv-transactions').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(`Date,Description,Amount\n${rows.join('\n')}`) }); await page.getByRole('button', { name: /^Import 4000/ }).click(); await page.locator('.preview').waitFor({ state: 'detached' });
  const start = Date.now(); await go(page, 'Finance'); await page.getByRole('button', { name: 'All', exact: true }).click(); await page.getByText('Left since the start').waitFor(); const took = Date.now() - start; assert.ok(took < 2500, `${took} ms`); assert.equal(await page.locator('.list tbody tr').count(), 25);
});

if (!only || 'two people on a real server'.includes(only)) {
  const folder = await mkdtemp(join(tmpdir(), 'founder-')), port = 8800 + (process.pid % 400), base = `http://127.0.0.1:${port}/`;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../bin/founder-dashboard.mjs', import.meta.url)), 'start', '--data', folder, '--port', String(port)]); let output = '';
  await new Promise((resolve, reject) => { child.stdout.on('data', (t) => { output += t; if (/Ctrl/.test(output)) resolve(); }); child.stderr.on('data', (t) => { output += t; }); child.once('exit', () => reject(new Error(output))); });
  await check('two people on a real server', {}, async (nora, _, watch) => {
    await nora.goto(base); await nora.getByText('Almost ready').waitFor();
    await nora.goto(output.match(/http\S+key=\S+/)[0]); await nora.reload(); await nora.getByLabel('Company name').fill('Real Company'); await nora.locator('#g-currency').selectOption('GBP');
    for (const [id, value] of [['g-name', 'Nora'], ['g-email', 'nora@example.com'], ['g-pass', 'a long password 1'], ['g-name2', 'Elias'], ['g-email2', 'elias@example.com'], ['g-pass2', 'short']]) await nora.locator(`#${id}`).fill(value);
    await nora.getByRole('button', { name: 'Create the dashboard' }).click(); await nora.getByText('The password of Elias needs at least 10 characters.').waitFor(); await nora.locator('#g-pass2').fill('a long password 2'); await nora.getByRole('button', { name: 'Create the dashboard' }).click();
    await nora.getByText('Real Company').waitFor(); for (const p of PAGES) { await open(nora, p, base); await noSideScroll(nora, `empty ${p}`); }
    const other = await browser.newContext({ viewport: { width: 1200, height: 800 } }), elias = watch(await other.newPage(), 'Elias: ');
    try {
      await elias.goto(base); await elias.getByLabel('Email').fill('elias@example.com'); await elias.getByLabel('Password').fill('wrong password'); await elias.getByRole('button', { name: 'Sign in' }).click(); await elias.getByText('is not right').waitFor(); await elias.getByLabel('Password').fill('a long password 2'); await elias.getByRole('button', { name: 'Sign in' }).click(); await elias.locator('#page h1').waitFor();
      await open(nora, 'partner', base); await nora.getByRole('button', { name: 'Propose something new' }).click(); await nora.getByLabel('What has to be done').fill('Weigh the fork'); await nora.getByRole('button', { name: 'Send proposal' }).click();
      await elias.getByText('Nora asks').waitFor(); await go(elias, 'Proposals'); await elias.getByRole('button', { name: 'Accept' }).click();
      await nora.locator('#page').getByRole('button', { name: /Weigh the fork/ }).waitFor();
      await go(nora, 'Settings'); await nora.getByLabel('Name', { exact: true }).fill('New Name'); await nora.getByRole('button', { name: 'Save company' }).click(); await elias.locator('.brand').getByText('New Name').waitFor();
      await nora.getByRole('button', { name: 'Sign out' }).click(); await nora.getByRole('heading', { name: 'Sign in' }).waitFor(); assert.equal(await nora.locator('#app').isVisible(), false);
    } finally { await other.close(); }
  });
  child.removeAllListeners('exit'); await new Promise((r) => { child.once('exit', r); child.kill(); }); await rm(folder, { recursive: true, force: true });
}
await browser.close(); await site.close();
console.log(`\n${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
