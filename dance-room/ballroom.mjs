import {readFile, realpath, stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLocalAssets} from '../scripts/local-assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const jsonFile = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const mime = {'.mjs':'text/javascript', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.glb':'model/gltf-binary',
  '.mp3':'audio/mpeg', '.webp':'image/webp', '.jpg':'image/jpeg', '.png':'image/png', '.ttf':'font/ttf', '.ico':'image/x-icon'};

export async function loadBallroom() {
  const [catalog, guests, games, rows, reference, archive] = await Promise.all([
    jsonFile('site/ballroom/catalog.json'), jsonFile('local/ballroom-songs.json'), jsonFile('configs/dance_games.json'),
    jsonFile('configs/dance_notes.json'), jsonFile('site/ballroom/charts/waltz-1.json'), createLocalAssets(root)
  ]);
  const notesByGame = new Map(), generated = new Map();
  for (const [id, row] of Object.entries(rows)) {
    if (!notesByGame.has(row.music_id)) notesByGame.set(row.music_id, []);
    notesByGame.get(row.music_id).push({id, row});
  }
  for (const song of catalog.songs) {
    song.charts = [];
    for (const [id, game] of Object.entries(games)) {
      if (game.group !== games[song.id].group || game.dance_music_event !== song.event) continue;
      const source = notesByGame.get(Number(id));
      if (!source?.length || source.length !== game.qte_num || source.some(({row}) => ![1,2,3].includes(row.type))) continue;
      const notes = source.map(({id, row}) => {
        const trigger = row.perfect_trigger_time || row.perfect_trigger_time_combine || row.perfect_trigger_time2 || row.perfect_trigger_time3 || row.perfect_trigger_time4;
        const variants = row.random_group_id === -1 ? {} : {
          layoutGroup:row.random_group_id,
          positions:[1,2,3].map(n=>[row['offset_x_alt_'+n],row['offset_y_alt_'+n]])
        };
        return {id, ...variants, time:(trigger + game.qte_delays - game.music_delay)/1000, x:row.offset_x, y:row.offset_y, type:row.type, ...(row.type !== 1 ? {group:row.group} : {})};
      }).sort((a,b) => a.time-b.time);
      const chains = new Map();
      for (const note of notes) {
        if (note.type === 1) continue;
        const key = note.type+'-'+note.group;
        const previous = chains.get(key);
        if (previous) { previous.next = note.id; note.previous = previous.id; }
        chains.set(key,note);
      }
      const path = 'ballroom/charts/'+id+'.json';
      const [,comboStep,comboMultiplier] = game.combo_reward_params[0];
      generated.set('/'+path, JSON.stringify({id:song.id+'-'+game.difficulty, songId:song.id, title:song.title,
        difficulty:game.difficulty, canvas:reference.canvas, leadIn:reference.leadIn, windows:reference.windows,
        rules:reference.rules, comboStep, comboMultiplier, notes}));
      song.charts.push({difficulty:game.difficulty, count:notes.length, path});
    }
    song.charts.sort((a,b) => a.difficulty-b.difficulty);
  }
  for (const guest of guests) {
    const base = catalog.songs.find(song => song.id === guest.choreography);
    catalog.songs.push({...guest, lead:base.lead, follow:base.follow, source:base.source, offset:0, charts:[]});
  }
  generated.set('/ballroom/catalog.json', JSON.stringify(catalog));
  const page = await readFile(new URL('./public/ballroom.html', import.meta.url),'utf8');
  const allowed = new Set([...page.matchAll(/(?:src|href)="([^"?#]+)"/g)].map(match => '/'+match[1]));
  for (const song of catalog.songs) {
    allowed.add('/'+song.audio); allowed.add('/'+song.poster);
    if (song.source.camera?.length) allowed.add('/originals/'+song.source.camera[0]);
  }
  for (const path of ['local/ballroom-venues.json','local/castle-sky-stage.js','local/castle-sky-groups.mjs','duel/arena.glb',
    'archive/res/ui/font/uifont_cn_title.ttf','sprites/2b981dd85556c3/3.webp']) allowed.add('/'+path);
  const assetPath = /^\/(?:ballroom\/(?:scenes|tracks|ui)\/|ballroom\/preview\.webp$|local\/venue-previews\/|pictures\/ui\/|release-build\/(?:castle|local-scene-props)\/|editable\/(?:wear\/|models\/|textures\/|(?:male|female)-player\.glb$)|theme\/(?:action-assets|outfit-materials|appearance-assets)\/)/;
  async function file(path) {
    if ((!allowed.has(path) && !assetPath.test(path)) || path.split('/').some(part => part.startsWith('.')) || path.includes('\\')) return null;
    const bases = path.startsWith('/memory/') ? ['release-build/memory-runtime','dance-room/assets'] : ['site','','dance-room/assets'];
    for (const base of bases) {
      try {
        const target = await realpath(resolve(root,base,'.'+path));
        if (target.startsWith(resolve(root)+sep) && (await stat(target)).isFile()) return target;
      } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; }
    }
    return archive(path);
  }
  return {generated, file};
}

export async function serveAsset(req,res,filename) {
  const {size} = await stat(filename);
  let start=0, end=size-1, status=200;
  const headers={'Content-Type':mime[extname(filename)] || 'application/octet-stream','Accept-Ranges':'bytes'};
  if (req.headers.range) {
    const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (range && (range[1] || range[2])) {
      start=range[1] ? Number(range[1]) : Math.max(0,size-Number(range[2]));
      if (range[1] && range[2]) end=Math.min(end,Number(range[2]));
    } else start=size;
    if (start>end) return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
    status=206; headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  res.writeHead(status,{...headers,'Content-Length':Math.max(0,end-start+1)});
  if (req.method==='HEAD' || !size) return res.end();
  const stream=createReadStream(filename,{start,end});
  res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
}
