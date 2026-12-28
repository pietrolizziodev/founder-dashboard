// Gets the one program the real dashboard needs: PocketBase, a single file with a database inside.
// The version is fixed, and the download is used only if its SHA-256 is the one written here.
import { createHash } from 'node:crypto';
import { chmod, mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

export const VERSION = '0.40.6';
const SHA256 = {
  darwin_amd64: '970464cfdb8faf0ad57e0b6b806fd85e81f99cb78000a1c9f78cdcb1b36d4b7a',
  darwin_arm64: '7f2f7544e9ee5994ab69f84b22a4ab9a3bcfed58c1dad7206d05ebeb753f968b',
  linux_amd64: '0e1f609158ed945f809f8a02ae012aa0427129c66ebb63c1aee76f2c0309373f',
  linux_arm64: 'd22c66ceb67ca92b7d767f36d826e848a276bcfa3c197ead20bf87c42208984f',
  linux_armv7: '33f1145b80531df8ecca8f6d90387f6f661e1169e313689fbb070d5ee21621c0',
  windows_amd64: '33a2a1d255cadded77346fc7f5de37dca21ba4bad0d9cae0235a50b3b703d6d9',
  windows_arm64: '7ca50a72b768965f0da194b907d2a1e8865e614cdbebb27fa64ca7ff1d7f5182',
};

export const programName = process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase';
const cache = () => process.env.FOUNDER_CACHE || join(process.env.LOCALAPPDATA || process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'founder-dashboard');

export async function getPocketBase(say = console.log) {
  const system = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform], chip = { x64: 'amd64', arm64: 'arm64', arm: 'armv7' }[process.arch], name = `${system}_${chip}`;
  if (!SHA256[name]) throw new Error(`There is no PocketBase build for ${process.platform} ${process.arch}. See https://pocketbase.io/docs`);
  const folder = join(cache(), VERSION), program = join(folder, programName);
  if (await stat(program).then((s) => s.isFile(), () => false)) return program;
  say(`Downloading PocketBase ${VERSION} (about 13 MB, only the first time)`);
  const answer = await fetch(`https://github.com/pocketbase/pocketbase/releases/download/v${VERSION}/pocketbase_${VERSION}_${name}.zip`).catch((error) => { throw new Error(`The download did not start: ${error.cause?.code || error.message}. Check the connection and try again.`); });
  if (!answer.ok) throw new Error(`The download failed (${answer.status}). Try again in a minute.`);
  const zip = Buffer.from(await answer.arrayBuffer());
  const sum = createHash('sha256').update(zip).digest('hex');
  if (sum !== SHA256[name]) throw new Error('The downloaded file is not the expected one, so it was not used. Try again, and open an issue if it happens twice.');
  await mkdir(folder, { recursive: true });
  // Written under another name first: a download cut in half never looks finished.
  const draft = `${program}.${process.pid}.new`;
  await writeFile(draft, unzipOne(zip, programName));
  await chmod(draft, 0o755);
  await rename(draft, program);
  return program;
}

// Reads one file out of a zip, from the list at its end. Node.js has no unzip of its own.
export function unzipOne(zip, wanted) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('The archive cannot be read.');
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const method = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength), local = zip.readUInt32LE(at + 42);
    if (name === wanted) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), body = zip.subarray(start, start + size);
      return method === 0 ? Buffer.from(body) : inflateRawSync(body);
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`${wanted} is not in the archive.`);
}
