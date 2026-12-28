// Copies the three bundled modules from their own repositories into web/modules, with their licenses.
//   node scripts/update-modules.mjs /path/to/the/folder/with/the/clones
// The clones are github.com/pietrolizziodev/{agent-office-3d,second-brain-3d,shared-brain-3d}.
import { execFileSync } from 'node:child_process';
import { cp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = process.argv[2], to = fileURLToPath(new URL('../web/modules/', import.meta.url));
if (!from) { console.error('Say where the clones are: node scripts/update-modules.mjs /path/to/clones'); process.exit(1); }
const commit = (repo) => execFileSync('git', ['-C', join(from, repo), 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

await rm(to, { recursive: true, force: true });
const office = join(from, 'agent-office-3d');
execFileSync(npm, ['ci', '--omit=dev', '--silent'], { cwd: office, stdio: 'inherit', shell: process.platform === 'win32' });
execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: office, stdio: 'ignore' });
await cp(join(office, 'dist'), join(to, 'office'), { recursive: true });
for (const [repo, name] of [['second-brain-3d', 'second-brain'], ['shared-brain-3d', 'shared-brain']]) {
  await cp(join(from, repo, 'web'), join(to, name), { recursive: true });
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) await cp(join(from, repo, file), join(to, name, file));
}
const lines = [['office', 'agent-office-3d'], ['second-brain', 'second-brain-3d'], ['shared-brain', 'shared-brain-3d']].map(([name, repo]) => `- \`${name}\`: [${repo}](https://github.com/pietrolizziodev/${repo}) at ${commit(repo)}`);
await writeFile(join(to, 'README.md'), `# Bundled modules\n\nCopies made by \`scripts/update-modules.mjs\`. Change them in their own repositories, not here.\n\n${lines.join('\n')}\n`);
console.log(lines.join('\n'));
