import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { get } from 'node:http';

async function serve(t, local) {
  const child = spawn(process.execPath, ['scripts/serve.mjs', ...(local ? ['--local'] : [])],
    { cwd: new URL('../', import.meta.url), env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; } });
  return new Promise((resolve, reject) => {
    let output = '', errors = '';
    const timer = setTimeout(() => reject(Error('Preview did not start: ' + errors)), 20000);
    child.stderr.on('data', chunk => { errors += chunk; });
    child.stdout.on('data', chunk => {
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
      if (url) { clearTimeout(timer); resolve(url); }
    });
    child.once('exit', () => { clearTimeout(timer); reject(Error('Preview exited: ' + errors)); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
  });
}

test('local preview serves the complete playground and local audiovisual media', async t => {
  const url = await serve(t, true);
  const home = await fetch(url);
  assert.match(await home.text(), /本地完整版/);
  assert.match(home.headers.get('content-security-policy'), /connect-src 'self'/);
  for (const page of ['dorm.html', 'castle.html', 'ballroom.html', 'duel.html', 'cards.html', 'materials.html', 'collection.html','scenes.html','scene-tour.html','local/selfie.html','local/wizard-space.html','config.html']) {
    const response = await fetch(url + page);
    assert.equal(response.status, 200, page);
  }
  const status = await (await fetch(url + 'api/local-status')).json();
  assert.equal(status.mode, 'local');
  assert.equal(status.ready, true, JSON.stringify(status.missing));
  assert.equal(status.music, 60);
  const ballroom = await (await fetch(url+'ballroom/catalog.json')).json();
  const jump = ballroom.songs.find(song=>song.id==='jump');
  const jazz = ballroom.songs.find(song=>song.id===jump.choreography);
  assert.equal(status.songs,ballroom.songs.length);
  assert.match(jazz.title,/爵士/);
  assert.deepEqual([jump.lead,jump.follow],[jazz.lead,jazz.follow]);
  assert.equal((await fetch(url+jump.poster,{method:'HEAD'})).status,200);
  const worlds=await (await fetch(url+'local/exploration-worlds.json')).json();assert.equal(status.worlds,worlds.length);assert.equal(worlds.length,3);
  for(const world of worlds){assert.equal((await fetch(url+world.preview,{method:'HEAD'})).status,200,world.title);for(const prop of world.props)assert.equal((await fetch(url+prop.url,{method:'HEAD'})).status,200,prop.url);}
  const sceneIndex=await (await fetch(url+'local/scene-archive.json')).json();
  assert.equal(status.venues,sceneIndex.venueCount);assert.ok(status.venues>=16);
  assert.equal(status.exhibits,sceneIndex.exhibitStats.ready);assert.ok(status.exhibits>=450);
  assert.equal(sceneIndex.counts.local,sceneIndex.rows.filter(row=>row.present).length);
  assert.equal(sceneIndex.counts.configured,sceneIndex.rows.filter(row=>row.ids.length).length);
  assert.equal(sceneIndex.counts.configuredPresent+sceneIndex.counts.missing,sceneIndex.counts.configured);
  assert.equal(sceneIndex.venues.length+2,sceneIndex.venueCount);
  for(const venue of sceneIndex.venues) for(const path of [venue.url,venue.floorTexture,venue.treeTexture,...(venue.sourceProps||[])].filter(Boolean))assert.equal((await fetch(url+path,{method:'HEAD'})).status,200,path);
  const style=await (await fetch(url+'local/magic-theme.css')).text();assert.match(style,/magic-close/);assert.match(style,/border-image/);
  for(const path of ['pictures/ui/7f6fae28.webp','sprites/2b981dd85556c3/3.webp','local/outfit-fx-catalog.js'])assert.equal((await fetch(url+path,{method:'HEAD'})).status,200,path);
  const cards = await (await fetch(url + 'catalog.js')).text();
  assert.ok(cards.includes('/videos/'));
  assert.ok(!cards.includes('https://github.com/'));
  for (const asset of ['memory/images/596dc967dd486bba.webp',
    'theme/appearance-assets/f769a8301c5d8f1e7.js', 'duel/arena.glb']) {
    assert.equal((await fetch(url + asset, { method: 'HEAD' })).status, 200, asset);
  }
  for (const media of ['memory/audio/Play_waltz_1.mp3', jump.audio, 'videos/video-56db41d3-mozhou_1001.mp4']) {
    const response = await fetch(url + media, { headers: { Range: 'bytes=0-31' } });
    assert.equal(response.status, 206, media);
    assert.equal((await response.arrayBuffer()).byteLength, 32);
  }
  // Every music entry has a browser-playable track, its original cover and record art.
  const memoryCatalog = await (await fetch(url + 'memory-catalog.json')).json();
  const music = memoryCatalog.filter(item => item.kind === '音乐');
  const rooms = music.filter(item => item.group === '巫师空间原声');
  assert.equal(rooms.length, 20);
  assert.equal(music.filter(item => item.group === '舞会回忆').length, 40);
  assert.equal(new Set(rooms.map(item => item.poster)).size, 20);
  assert.equal(new Set(rooms.map(item => item.wem)).size, 20);
  assert.match(rooms.find(item => item.title === '黑湖寂秘').wem, /956192028\.wem$/);
  assert.match(rooms.find(item => item.title === '永夜之息·房间音乐').wem, /596981416\.wem$/);
  for (const path of new Set(music.flatMap(item => [item.poster, item.disk, item.url]))) {
    assert.ok(path, 'Missing music art or media');
    const response = await fetch(url + path, {method: 'HEAD'});
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), path.endsWith('.mp3') ? /^audio\/mpeg/ : /^image\//, path);
  }
  for (const row of rooms) {
    const response = await fetch(url + row.url, {headers: {Range: 'bytes=0-31'}});
    assert.equal(response.status, 206, row.title);
    assert.equal((await response.arrayBuffer()).byteLength, 32);
  }
  const rejectedHost = await new Promise((resolve, reject) => {
    get(url, { headers: { Host: 'public.example' } }, response => {
      response.resume(); resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(rejectedHost, 403);
  assert.equal((await fetch(url + '%2egit/config')).status, 404);
});

test('public preview exposes neither the local launcher nor the interactive modules', async t => {
  const url = await serve(t, false);
  assert.equal((await fetch(url)).status, 200);
  for (const path of ['local/index.html', 'api/local-status', 'dorm.html', 'ballroom.html',
    'duel.html', 'duel/arena.glb', 'editable/male-player.glb', 'memory/audio/Play_waltz_1.mp3',
    'memory/audio/room-1.mp3', 'local/music-library.json', 'memories-local.css', 'pictures/image/f63d8064.webp','local/magic-theme.css','local/scene-archive.json','local/scene-exhibits.json','local/exploration-worlds.json','local/exploration-stages.js','local/tour-magic.js','scene-tour.html','scenes.html','local/outfit-fx-catalog.js']) {
    assert.equal((await fetch(url + path)).status, 404, path);
  }
});
