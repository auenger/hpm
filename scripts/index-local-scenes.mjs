import { readFile, readdir, writeFile, stat } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Index original scene files and configuration references, without reconstructing maps.
const repo = fileURLToPath(new URL('../', import.meta.url));
const originals = resolve(repo, 'originals');
const json = path => readFile(resolve(repo, path), 'utf8').then(JSON.parse);
const [params, maps, venues] = await Promise.all([json('configs/scene_param.json'), json('configs/scene_map.json'), json('local/ballroom-venues.json')]);
const exhibits = await json('local/scene-exhibits.json').catch(()=>({stats:{attempted:0,ready:0},attempts:{}}));
const rows = new Map();
const normal = path => path.replaceAll('\\', '/').replace(/^\/?res\//,'').replace(/^\//,'').toLowerCase();
const rowFor = path => {
  const key = normal(path);
  if (!rows.has(key)) rows.set(key, {path:key, present:false, ids:[], names:[]});
  return rows.get(key);
};
const byMap = new Map();
for (const entry of Object.values(maps)) {
  const id = String(entry.map_id);
  if (!byMap.has(id)) byMap.set(id, new Set());
  if (entry.name) byMap.get(id).add(entry.name);
}
for (const [id, entry] of Object.entries(params)) {
  if (typeof entry.scene_file !== 'string' || !entry.scene_file.toLowerCase().endsWith('.scn')) continue;
  const row = rowFor(entry.scene_file);row.ids.push(id);
  row.names.push(...(byMap.get(id) || []));
}
for (const entry of await readdir(originals,{recursive:true,withFileTypes:true})) {
  if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.scn')) continue;
  const file = resolve(entry.parentPath || entry.path,entry.name);
  const row = rowFor(relative(originals,file));row.present = true;row.bytes = (await stat(file)).size;
}
const known = {
  'scene/wuhui_01/wuhui_01.scn':['经典舞厅','wuhui_01'],
  'scene/wuhui_xingkong/wuhui_xingkong.scn':['星空舞厅','wuhui_xingkong'],
  'scene/pvp_juedou/pvp_juedou1v1.scn':['礼堂训练场模型','arena-dance'],
  'scene/shitang/shitang.scn':['霍格沃茨礼堂'],
  'scene/huogewozi/huogewozi.scn':['霍格沃茨城堡·白天'],
  'scene/huogewozi_heiye/huogewozi_heiye.scn':['霍格沃茨城堡·夜晚'],
  'scene/sushe_new/sushe_gelanfenduo.scn':['格兰芬多寝室',null,'gelanfenduo'],
  'scene/sushe_new/sushe_heqipaqi.scn':['赫奇帕奇寝室',null,'heqipaqi'],
  'scene/sushe_new/sushe_lawenkelao.scn':['拉文克劳寝室',null,'lawenkelao'],
  'scene/sushe_new/sushe_silaitelin.scn':['斯莱特林寝室',null,'silaitelin']
};
const manifest = new Set((await readFile(resolve(repo,'manifest-only.txt'),'utf8')).split(/\r?\n/).filter(path=>path.toLowerCase().endsWith('.scn')).map(normal));
const data = [...rows.values()].map(row => {
  const hint=known[row.path];row.names=[...new Set(row.names)].sort();
  row.title=hint?.[0] || row.names.find(name=>/[\u4e00-\u9fff]/.test(name)) || row.path.split('/').pop().replace(/\.scn$/,'');
  if(hint?.[1])row.dance=hint[1];if(hint?.[2])row.dorm=hint[2];
  if(row.present&&exhibits.attempts[row.path])row.exhibit=exhibits.attempts[row.path];
  const pavilion=venues.find(v=>v.sourceFolder&&row.path.split('/').includes(v.sourceFolder));if(pavilion)row.pavilion=pavilion.id;
  row.kind=row.ids.length?'配置场景':'附属场景文件';
  if(!row.present&&manifest.has(row.path))row.manifestListed=true;
  return row;
}).sort((a,b)=>Number(!!b.dance||!!b.dorm)-Number(!!a.dance||!!a.dorm)||Number(!!b.ids.length)-Number(!!a.ids.length)||Number(b.present)-Number(a.present)||a.path.localeCompare(b.path));
// Measure source placements, not a copied/rendered level. This helps locate
// spacious candidates without announcing unfinished maps as playable.
const main=data.filter(row=>row.present&&row.ids.length);let next=0;
await Promise.all(Array.from({length:8},async()=>{
 while(next<main.length){const row=main[next++];try{
  const xml=await readFile(resolve(originals,row.path),'utf8');const tags=xml.match(/<model\b[^>]*>/gi)||[];
  const positions=tags.map(tag=>tag.match(/\bPosition\s*=\s*"([^"]+)"/i)?.[1]?.split(',').map(Number)).filter(p=>p?.length===3&&p.every(Number.isFinite));
  row.modelNodes=tags.length;
  if(positions.length>2){const span=[0,2].map(i=>Math.max(...positions.map(p=>p[i]))-Math.min(...positions.map(p=>p[i])));row.placementSpan=span.map(v=>Math.round(v));}
 }catch{/* Some source records use other engine representations. */}}
}));
const counts = {configured:data.filter(r=>r.ids.length).length,configuredPresent:data.filter(r=>r.ids.length&&r.present).length,local:data.filter(r=>r.present).length,missing:data.filter(r=>!r.present).length,manifestOnly:data.filter(r=>r.manifestListed).length,auxiliary:data.filter(r=>!r.ids.length&&r.present).length};
await writeFile(resolve(repo,'local/scene-archive.json'),JSON.stringify({counts,venueCount:venues.length+2,exhibitStats:exhibits.stats,venues,rows:data}));
console.log(counts);
