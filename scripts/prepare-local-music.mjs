import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// Render only the local room-music archive; nothing is added to public packs.
const exec = promisify(execFile);
const repo = fileURLToPath(new URL('../', import.meta.url));
const { rooms } = JSON.parse(await readFile(resolve(repo, 'local/music-library.json'), 'utf8'));
const scratch = await mkdtemp(join(tmpdir(), 'hpm-room-music-'));
const stage = resolve(repo, 'release-build/memory-runtime');
const force = process.argv.includes('--force');
async function exists(path) { try { await access(path); return true; } catch { return false; } }

async function prepare(row) {
  const source = resolve(repo, row.wem);
  const destination = resolve(stage, row.url);
  const wav = join(scratch, row.id + '.wav');
  const mp3 = join(scratch, row.id + '.mp3');
  await access(source);
  await access(resolve(repo, row.poster));
  if (force || !await exists(destination)) {
    await exec('vgmstream-cli', ['-i', '-o', wav, source]);
    await exec('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-q:a', '3', '-ac', '2', mp3]);
    await mkdir(dirname(destination), { recursive: true });
    // Stage beside the destination so the final move works across volumes.
    const temporary = destination + '.part';
    try {
      await copyFile(mp3, temporary);
      await rename(temporary, destination);
    } finally { await rm(temporary, { force: true }); }
  }
  const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', destination]);
  const duration = Number(stdout.trim());
  if (!Number.isFinite(duration) || Math.abs(duration - row.duration) > 0.15) {
    throw Error(`${row.title} audio duration mismatch: ${duration} / ${row.duration}`);
  }
  console.log(`${row.title} · ${duration.toFixed(2)}s`);
}

try {
  let next = 0;
  const results = await Promise.allSettled(Array.from({ length: 4 }, async () => {
    while (next < rooms.length) await prepare(rooms[next++]);
  }));
  const errors = results.filter(result => result.status === 'rejected');
  if (errors.length) throw new AggregateError(errors.map(result => result.reason), 'Room music preparation failed');
  console.log(`本地房间音乐已准备：${rooms.length} 首`);
} finally { await rm(scratch, { recursive: true, force: true }); }
