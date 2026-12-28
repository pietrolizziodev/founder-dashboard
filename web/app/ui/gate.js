// What you see before the dashboard when there is a server: the first setup, or the sign-in.
import { CURRENCIES } from '../core/format.js';

const template = document.createElement('template');
const frame = (title, text, inside) => { template.innerHTML = `<div class="gate"><span class="whose" data-side="ab" aria-hidden="true"></span><div><h1>${title}</h1><p>${text}</p></div>${inside}</div>`; return template.content.cloneNode(true); };
const field = (id, label, type, more = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" ${more}></div>`;
const PASSWORD = 'autocomplete="new-password" minlength="10" required';

export async function showGate(app, host, enter) {
  const setup = app.setupNeeded, key = new URLSearchParams(location.hash.split('?')[1] || '').get('key') || '';
  if (setup && !key) {
    host.replaceChildren(frame('Almost ready', 'Open the setup address printed in the terminal where you started the dashboard. It has a key at the end, so nobody else can take the first account.', ''));
    return;
  }
  host.replaceChildren(setup
    ? frame('Set up your dashboard', 'It takes a minute. Everything stays in the folder where you started it.', `<form novalidate>
        ${field('g-company', 'Company name', 'text', 'maxlength="80" required')}
        <div class="field"><label for="g-currency">Currency</label><select id="g-currency">${CURRENCIES.map((c) => `<option>${c}</option>`).join('')}</select></div>
        <fieldset><legend>You</legend>${field('g-name', 'Name', 'text', 'maxlength="60" autocomplete="given-name" required')}${field('g-email', 'Email', 'email', 'autocomplete="username" required')}${field('g-pass', 'Password, at least 10 characters', 'password', PASSWORD)}</fieldset>
        <fieldset><legend>Your partner</legend><p>Leave it empty if you work alone. You can add a partner later.</p>${field('g-name2', 'Name', 'text', 'maxlength="60" autocomplete="off"')}${field('g-email2', 'Email', 'email', 'autocomplete="off"')}${field('g-pass2', 'First password, at least 10 characters', 'password', 'autocomplete="new-password"')}</fieldset>
        <p class="form-problem" role="alert"></p><button class="button primary" type="submit">Create the dashboard</button></form>`)
    : frame('Sign in', 'Use the email and password chosen at the first setup.', `<form novalidate>${field('g-email', 'Email', 'email', 'autocomplete="username" required')}${field('g-pass', 'Password', 'password', 'autocomplete="current-password" required')}<p class="form-problem" role="alert"></p><button class="button primary" type="submit">Sign in</button></form>`));
  const form = host.querySelector('form'), problem = host.querySelector('.form-problem'), value = (id) => host.querySelector(`#${id}`).value.trim(), secret = (id) => host.querySelector(`#${id}`).value;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button'); button.disabled = true; problem.textContent = '';
    try {
      if (setup) {
        const people = [{ name: value('g-name'), email: value('g-email'), password: secret('g-pass') }];
        if (value('g-name2') || value('g-email2') || secret('g-pass2')) people.push({ name: value('g-name2'), email: value('g-email2'), password: secret('g-pass2') });
        await app.store.setup({ key, company: value('g-company'), currency: value('g-currency'), people });
        app.setupNeeded = false; history.replaceState(null, '', '#/today');
      }
      await app.store.signIn(value('g-email'), secret('g-pass'));
      await enter();
    } catch (error) { problem.textContent = error.message; } finally { button.disabled = false; }
  });
  form.querySelector('input').focus();
}
