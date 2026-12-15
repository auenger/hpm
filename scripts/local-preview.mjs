import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, sep, basename } from 'node:path';
import { runInNewContext } from 'node:vm';
import { createLocalAssets } from './local-assets.mjs';

// These routes exist only in the loopback preview server, never in dist/.
const pages = new Map([
  ['/index.html', 'local/index.html'],
  ['/dorm.html', 'index.html'],
  ['/castle.html', 'local/castle.html'],
  ['/cards.html', 'local/cards.html'],
  ['/museum.js', 'local/museum.js'],
  ['/card-gallery.js', 'local/card-gallery.js'],
  ['/theme/card-gallery.js', 'local/card-gallery.js'],
  ['/collection.html', 'local/collection.html'],
  ['/archive-museum.js', 'museum.js'],
  ['/materials.html', 'local/materials.html'],
  ['/scenes.html', 'local/scenes.html'],
  ['/scene-tour.html', 'local/scene-tour.html'],
  ['/memories.js', 'local/memories.js'],
  ['/memories-local.css', 'local/memories.css'],
]);
const releasePrefix = 'https://github.com/auenger/hpm/releases/download/memorial-assets/';
const localMedia = value => typeof value === 'string' && value.startsWith(releasePrefix)
  ? '/videos/' + encodeURIComponent(basename(new URL(value).pathname)) : value;

export async function createLocalPreview(repo) {
  const root = await realpath(repo);
  const archivedAsset = await createLocalAssets(root);
  const data = { window: {} };
  runInNewContext(await readFile(resolve(root, 'site/catalog.js'), 'utf8'), data);
  const cards = data.window.spellCards.map(card => ({ ...card,
    media: card.media.map(item => item.map(localMedia)),
  }));
  const videos = data.window.publicVideos.map(video => ({ ...video, url: localMedia(video.url) }));
  const music = JSON.parse(await readFile(resolve(root, 'local/music-library.json'), 'utf8'));
  const memories = JSON.parse(await readFile(resolve(root, 'site/memory-catalog.json'), 'utf8'))
    .map(item => ({ ...item, url: localMedia(item.url),
      ...(music.danceDisks[item.id] ? { disk: music.danceDisks[item.id] } : {}),
    })).concat(music.rooms);
  const generated = new Map([
    ['/catalog.js', { type: 'text/javascript; charset=utf-8',
      body: 'window.spellCards=' + JSON.stringify(cards) + ';\nwindow.publicVideos=' + JSON.stringify(videos) + ';\n' }],
    ['/memory-catalog.json', { type: 'application/json', body: JSON.stringify(memories) }],
  ]);

  async function file(path) {
    const override = pages.get(path);
    const candidates = override ? [resolve(root, override)] : path.startsWith('/memory/')
      ? [resolve(root, 'release-build/memory-runtime', '.' + path)]
      : path.startsWith('/videos/')
        ? [resolve(root, 'release-build/videos', '.' + path.slice('/videos'.length))]
        : [resolve(root, 'site', '.' + path), resolve(root, '.' + path)];
    for (const candidate of candidates) {
      try {
        const found = await realpath(candidate);
        if (found.startsWith(root + sep) && (await stat(found)).isFile()) return found;
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
      }
    }
    return archivedAsset(path);
  }
  const ballroom = JSON.parse(await readFile(resolve(root, 'site/ballroom/catalog.json'), 'utf8'));
  const guestSongs = JSON.parse(await readFile(resolve(root, 'local/ballroom-songs.json'), 'utf8'));
  for (const song of guestSongs) {
    const dance = ballroom.songs.find(row => row.id === song.choreography);
    if (!dance) throw Error('缺少配对编舞：' + song.title);
    ballroom.songs.push({ ...song, lead: dance.lead, follow: dance.follow, source: dance.source, offset: 0 });
  }
  generated.set('/ballroom/catalog.json', { type: 'application/json', body: JSON.stringify(ballroom) });
  const venues = JSON.parse(await readFile(resolve(root, 'local/ballroom-venues.json'), 'utf8'));
  const duel = JSON.parse(await readFile(resolve(root, 'site/duel/catalog.json'), 'utf8'));
  const duelEffects = JSON.parse(await readFile(resolve(root, 'site/duel/effects.json'), 'utf8'));
  const stone = JSON.parse(await readFile(resolve(root, 'site', duel.stone), 'utf8'));
  const magicAssets = [...new Set(Object.values(duelEffects).flatMap(e => e.layers.flatMap(l=>[l.mesh,l.texture?.url].filter(Boolean))))];
  const worlds = JSON.parse(await readFile(resolve(root, 'local/exploration-worlds.json'), 'utf8'));
  const exhibits = JSON.parse(await readFile(resolve(root, 'local/scene-exhibits.json'), 'utf8'));
  const locations = JSON.parse(await readFile(resolve(root,'local/native-locations.json'),'utf8'));
  const required = ['/editable/male-player.glb', '/editable/female-player.glb',
    '/editable/dorms/gelanfenduo.glb', '/duel/arena.glb', '/memory/audio/Play_waltz_1.mp3',
    ...music.rooms.flatMap(row => ['/' + row.url, '/' + row.poster]),
    ...guestSongs.flatMap(row => ['/' + row.audio, '/' + row.poster]),
    '/local/common-room.html','/local/common-room.js','/local/common-room.css','/local/common-room-stickers.js','/local/common-room-pets.js',
    ...['room/room.json','ragdoll.glb','kneazle.glb','male.json','female.json','voice.json','dialogue.mp3','preview.webp'].map(name=>'/local/common-room/'+name),
    '/local/selfie.html','/local/selfie.js','/local/selfie.css','/local/load-castle-models.js',
    ...['dance.json','dance.bin','camera-arm.json','streetlamp.glb','street.mp3','preview.webp'].map(name=>'/local/selfie/'+name),
    '/local/magic-theme.css', '/pictures/ui/7f6fae28.webp','/sprites/2b981dd85556c3/3.webp',
    '/theme/scene-lighting.js','/release-build/castle/sunset.json','/local/native-locations.json',
    ...locations.flatMap(p=>['/release-build/native-locations/'+p.id+'.json','/release-build/native-locations/'+p.id+'.bin','/local/world-previews/'+p.id+'.webp']),
    '/local/tour-magic.js','/duel-fx.js','/duel-stone.js','/duel/catalog.json','/duel/effects.json','/duel/motions-male.json','/duel/motions-female.json',
    ...[duel.stone,...stone.parts,...duel.cards.map(card=>card.art),...magicAssets].map(path=>'/'+path),
    '/local/wizard-space.html','/local/wizard-space.js','/local/wizard-space.css','/local/piano.js','/local/world-previews/piano.jpg',
    ...Array.from({length:36},(_,i)=>'/editable/piano/'+(48+i)+'.mp3'),
    ...['zhukongjian/gudiangangqin','star/xkwh_xingkonggangqin','zhukongjian/wskj_zhu_01','zhukongjian/wskj_xk_01'].map(path=>'/editable/models/levelsets_model/furniture/themes/'+path+'.glb'),
    '/local/scene-archive.json','/local/scene-exhibits.json','/local/outfit-fx-catalog.js','/local/exploration-worlds.json','/local/exploration-stages.js',
    ...worlds.flatMap(world=>['/'+world.preview,...world.props.map(prop=>'/'+prop.url)]),
    ...venues.flatMap(venue=>[venue.url,venue.castleManifest,venue.floorTexture,venue.treeTexture,...(venue.sourceProps||[])].filter(Boolean).map(path=>'/'+path)),
    ...[...ballroom.scenes,...venues].map(venue=>'/'+(venue.preview||'local/venue-previews/'+venue.id+'.webp')),
    ...new Set(Object.values(exhibits.exhibits).flatMap(room=>room.props.map(prop=>'/'+prop.url)))];
  const missing = [];
  for (const path of required) if (!await file(path)) missing.push(path);
  return { file, generated, status: { mode: 'local', ready: missing.length === 0,
    features: ['宿舍与换装', '巫师空间与钢琴', '舞会', '决斗训练场', '卡册与影片', '完整素材馆', '音乐唱片馆', '自由探索世界'],
    cards: cards.length, songs: ballroom.songs.length,
    music: memories.filter(row => row.kind === '音乐').length, venues: ballroom.scenes.length+venues.length, exhibits:exhibits.stats.ready, worlds:worlds.length, locations:locations.length, missing } };
}
