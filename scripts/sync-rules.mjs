// The server runs the same rules as the browser. PocketBase needs them as a CommonJS file, so this writes the copy.
//   node scripts/sync-rules.mjs          writes server/hooks/rules.js
//   node scripts/sync-rules.mjs --check  fails when the copy is old (npm test runs it)
import { readFile, writeFile } from 'node:fs/promises';

const source = new URL('../web/app/core/rules.js', import.meta.url), copy = new URL('../server/hooks/rules.js', import.meta.url);
const text = (await readFile(source, 'utf8')).replaceAll('\r\n', '\n');
if (!/\nexport \{[^}]+\};\n$/.test(text)) throw new Error('rules.js has to end with one export line');
const wanted = '// Made by scripts/sync-rules.mjs from web/app/core/rules.js. Change that file, not this one.\n' + text.replace(/\nexport (\{[^}]+\});\n$/, '\nmodule.exports = $1;\n');
if (process.argv.includes('--check')) {
  if ((await readFile(copy, 'utf8').catch(() => '')).replaceAll('\r\n', '\n') !== wanted) { console.error('server/hooks/rules.js is old. Run: npm run sync'); process.exit(1); }
} else { await writeFile(copy, wanted); console.log('server/hooks/rules.js is up to date'); }
