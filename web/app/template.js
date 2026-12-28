// A page is an .html file with the look and a .js file with the values. No build step, no eval.
//   {{name}}                        a value, always inserted as text
//   <x-for each="{{rows}}" as="r">  repeats what is inside
//   <x-if test="{{ok}}">            shows what is inside when true (x-else when false)
//   <x-node of="{{chart}}">         puts a DOM node made in JavaScript here
//   <x-icon name="plus">            an icon from ui/icons.js
//   on-click="{{save}}"             calls a function
//   data-style="width: {{n}}%"      a style that depends on a value (a style attribute would need a looser security policy)
// draw() changes only what is different, so the field you are typing in, the scroll and the focus stay where they are.
import { icon } from './ui/icons.js';

const pages = new Map();
const ONE = /^\s*\{\{\s*([\w.$]+)\s*\}\}\s*$/;
const ANY = /\{\{\s*([\w.$]+)\s*\}\}/g;

export async function load(url) {
  if (!pages.has(url)) {
    pages.set(url, fetch(url).then(async (answer) => {
      if (!answer.ok) throw new Error(`Page not found: ${url}`);
      return compile(await answer.text());
    }).catch((error) => { pages.delete(url); throw error; }));
  }
  return pages.get(url);
}

// x-for and x-if become <template>, otherwise the browser would move them out of tables.
export function compile(html) {
  const template = document.createElement('template');
  template.innerHTML = html.replace(/<x-(for|if|else)\b/g, '<template data-x="$1"').replace(/<\/x-(for|if|else)>/g, '</template>');
  return template;
}

function get(scope, path) {
  let value = scope;
  for (const key of path.split('.')) { if (value == null) return undefined; value = value[key]; }
  return value;
}
const text = (value) => (value == null || value === false ? '' : String(value));
const fill = (source, scope) => source.replace(ANY, (_, path) => text(get(scope, path)));
const valueOf = (source, scope) => { const m = source?.match(ONE); return m ? get(scope, m[1]) : fill(source || '', scope); };

function build(source, scope, out) {
  for (const node of source.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) { out.append(node.nodeValue.includes('{{') ? fill(node.nodeValue, scope) : node.nodeValue); continue; }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const kind = node.localName === 'template' ? node.dataset.x : '';
    if (kind === 'for') {
      const name = node.getAttribute('as') || 'item';
      (valueOf(node.getAttribute('each'), scope) || []).forEach((item) => build(node.content, { ...scope, [name]: item }, out));
      continue;
    }
    if (kind) { if (Boolean(valueOf(node.getAttribute('test'), scope)) === (kind === 'if')) build(node.content, scope, out); continue; }
    if (node.localName === 'x-node') { const made = valueOf(node.getAttribute('of'), scope); if (made) out.append(made); continue; }
    if (node.localName === 'x-icon') { out.append(icon(valueOf(node.getAttribute('name'), scope))); continue; }
    const element = node.cloneNode(false);
    let value;
    for (const { name, value: raw } of [...node.attributes]) {
      if (name.startsWith('on-')) { element.removeAttribute(name); const f = valueOf(raw, scope); if (typeof f === 'function') listen(element, name.slice(3), f); continue; }
      if (name === 'data-style') { element.removeAttribute(name); element.style.cssText = fill(raw, scope); continue; }
      if (!raw.includes('{{')) continue;
      const result = valueOf(raw, scope);
      if (name === 'value' && 'value' in element) { element.removeAttribute(name); value = text(result); continue; }
      if (result === false || result == null) element.removeAttribute(name);
      else element.setAttribute(name, result === true ? '' : String(result));
    }
    build(node, scope, element);
    if (value !== undefined) { element.value = value; element.wantedValue = value; }
    out.append(element);
  }
  return out;
}

const call = function (event) { return this.handlers?.[event.type]?.(event); };
export function listen(element, type, handler) {
  element.handlers ??= {};
  if (!(type in element.handlers)) element.addEventListener(type, call);
  element.handlers[type] = handler;
}

export function draw(template, values, container) {
  morph(container, build(template.content, values, document.createDocumentFragment()));
}

const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.dataset?.key === b.dataset?.key && a.id === b.id));

function morph(from, to) {
  let old = from.firstChild;
  for (const next of [...to.childNodes]) {
    // Something was added or removed above: look for the same keyed element further down before giving up.
    if (old && !same(old, next) && next.nodeType === 1 && next.dataset?.key) {
      let look = old.nextSibling;
      while (look && !same(look, next)) look = look.nextSibling;
      if (look) { while (old !== look) { const gone = old; old = old.nextSibling; gone.remove(); } }
    }
    if (!old) { from.append(next); continue; }
    if (!same(old, next)) { from.insertBefore(next, old); if (next.nodeType !== 1 || !next.dataset?.key) { const gone = old; old = old.nextSibling; gone.remove(); } continue; }
    if (next.nodeType === 1) update(old, next);
    else if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue;
    old = old.nextSibling;
  }
  while (old) { const gone = old; old = old.nextSibling; gone.remove(); }
}

function update(old, next) {
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of next.attributes) if (name !== 'style' && old.getAttribute(name) !== value) old.setAttribute(name, value);
  if (old.style && old.style.cssText !== next.style.cssText) old.style.cssText = next.style.cssText;
  if (old.handlers || next.handlers) {
    for (const type in next.handlers) listen(old, type, next.handlers[type]);
    for (const type in old.handlers) if (!next.handlers?.[type]) old.handlers[type] = undefined;
  }
  morph(old, next);
  if (next.wantedValue !== undefined && old.value !== next.wantedValue) old.value = next.wantedValue;
}
