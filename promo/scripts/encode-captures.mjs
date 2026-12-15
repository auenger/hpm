import {readdir, readFile, writeFile, mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const names = process.argv.slice(2);
const shots = names.length ? names : (await readdir(path.join(root, 'captures'))).filter(name => /^\d\d-/.test(name));
await mkdir(path.join(root, 'public/clips'), {recursive: true});
for (const shot of shots) {
  const dir = path.join(root, 'captures', shot);
  const capture = JSON.parse(await readFile(path.join(dir, 'capture.json'), 'utf8'));
  const output = path.join(root, 'public/clips', shot + '.mp4');
  if(capture.method === 'live-webgl-mediarecorder') {
    const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',path.join(dir,'native.webm'),
      '-vf','scale=1080:1440:flags=lanczos,setsar=1,fps=30','-t',String(capture.duration),
      '-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','-an',output],{stdio:'inherit'});
    if(result.status) process.exit(result.status);
    console.log(`${shot}: live WebGL recording → ${capture.duration}s / 30 fps`);
    continue;
  }
  const lines = ['ffconcat version 1.0'];
  const frames = capture.frames;
  for (let i = 0; i < frames.length; i++) {
    const end = frames[i+1]?.time ?? capture.duration;
    const start = i === 0 ? 0 : frames[i].time;
    lines.push(`file '${frames[i].file}'`, 'option framerate 1000', `duration ${Math.max(.001, end-start).toFixed(6)}`);
  }
  lines.push(`file '${frames.at(-1).file}'`, 'option framerate 1000');
  const list = path.join(dir, 'frames.ffconcat');
  await writeFile(list, lines.join('\n') + '\n');
  const result = spawnSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',list,
    '-vf','fps=30','-t',String(capture.duration),'-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p',
    '-movflags','+faststart','-an',output], {stdio:'inherit'});
  if (result.status) process.exit(result.status);
  console.log(`${shot}: ${frames.length} real browser frames → ${capture.duration}s / 30 fps`);
}
