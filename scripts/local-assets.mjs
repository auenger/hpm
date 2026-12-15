import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const unzip = promisify(execFile);
async function exists(path) { try { await access(path); return true; } catch { return false; } }

// Reuse local archives without copying gigabytes into a publishable build.
export async function createLocalAssets(repo) {
  const manifests = await Promise.all(['runtime-assets.json', 'media-assets.json']
    .map(name => readFile(resolve(repo, 'scripts', name), 'utf8').then(JSON.parse)));
  const pages = JSON.parse(await readFile(resolve(repo, 'scripts/pages-assets.json'), 'utf8'));
  manifests.push(Object.fromEntries(Object.entries(pages).map(([name, pack]) => [name, pack.sha256])));
  const entries = new Map(), verified = new Map(), pending = new Map();
  await Promise.all(Object.entries(Object.assign({}, ...manifests)).map(async ([name, hash]) => {
    const paths = [resolve(repo, 'release-build/runtime', name), resolve(repo, '.asset-cache', name)];
    const archive = await exists(paths[0]) ? paths[0] : paths[1];
    if (!await exists(archive)) return;
    const { stdout } = await unzip('unzip', ['-Z1', archive], { maxBuffer: 16 * 1024 * 1024 });
    for (const path of stdout.split('\n')) {
      if (!path || path.endsWith('/') || path.startsWith('/') || path.split('/').some(part => part.startsWith('.'))) continue;
      entries.set('/' + path, { archive, hash, path });
    }
  }));
  async function verify(entry) {
    if (!verified.has(entry.archive)) verified.set(entry.archive, (async () => {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(entry.archive)) hash.update(chunk);
      if (hash.digest('hex') !== entry.hash) throw Error('本地资源包校验失败：' + entry.archive);
    })());
    return verified.get(entry.archive);
  }
  return async function asset(path) {
    const entry = entries.get(path);
    if (!entry) return null;
    const output = resolve(repo, '.local-cache', entry.hash.slice(0, 16), entry.path);
    if (await exists(output)) return realpath(output);
    if (!pending.has(path)) pending.set(path, (async () => {
      await verify(entry);
      const { stdout } = await unzip('unzip', ['-p', entry.archive, entry.path],
        { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
      await mkdir(dirname(output), { recursive: true });
      const temporary = output + '.part-' + process.pid;
      await writeFile(temporary, stdout);
      await rename(temporary, output);
      return realpath(output);
    })().finally(() => pending.delete(path)));
    return pending.get(path);
  };
}
