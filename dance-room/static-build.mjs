import {cp, mkdir, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import {dirname, join, posix} from 'node:path';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {nightSkyGroups,terrainLight} from '../local/castle-sky-groups.mjs';
import {loadBallroom} from './ballroom.mjs';

// Materialize only references used by the standalone dance player under /dance/.
export async function buildDanceSite(out){
  const {file,generated}=await loadBallroom();
  const catalog=JSON.parse(generated.get('/ballroom/catalog.json'));
  const venues=JSON.parse(await readFile('local/ballroom-venues.json'));
  const pending=new Set(),copied=new Set();
  const page=await readFile('dance-room/public/ballroom.html','utf8');
  async function write(path,data){
    await mkdir(dirname(join(out,path)),{recursive:true});
    await writeFile(join(out,path),data);
  }
  function add(path){
    if(!path||copied.has(path))return;
    if(path.startsWith('/')||path.includes('..')||path.includes(':'))throw Error('舞会资源路径无效 '+path);
    pending.add(path);
  }
  const own=['mobile.css','partners.js','hit-sounds.js'];
  await mkdir(out,{recursive:true});
  for(const name of [...own,'hit-sounds'])await cp('dance-room/public/'+name,join(out,name),{recursive:true});
  const html=page.replace('href="local/magic-theme.css"','href="../ui/magic-theme.css"').replace('href="/practice">基础练习室','href="/">纪念册首页').replace('https://hpm.pub/rights.html','/rights.html');
  for(const [,path] of page.matchAll(/(?:src|href)="([^"#]+\.(?:css|js|ico))"/g))if(!own.includes(path))add(path);
  for(const [path,data] of generated)await write(path.slice(1),data);
  for(const name of ['local/ballroom-venues.json','local/castle-sky-stage.js','local/castle-sky-groups.mjs','ballroom/preview.webp','ballroom/tracks/waltz-1.json','editable/male-player.glb','editable/female-player.glb'])add(name);
  await cp('vendor/three/LICENSE',join(out,'three-LICENSE.txt'));
  for(const name of await readdir('site/ballroom/ui'))add('ballroom/ui/'+name);
  for(const room of [...catalog.scenes,...venues]){
    [room.url,room.floorTexture,room.treeTexture,room.preview||'local/venue-previews/'+room.id+'.webp',...(room.sourceProps||[]),...(room.props||[]).map(p=>p.url)].forEach(add);
    if(room.castleManifest){
      add(room.castleManifest);
      const manifest=JSON.parse(await readFile(await file('/'+room.castleManifest)));
      for(const group of nightSkyGroups(manifest)){
        const base=dirname(room.castleManifest);
        add(posix.join(base,group.file));
        const light=terrainLight(group);
        if(light)add(posix.join(base,light.image));
      }
      add(posix.join(dirname(room.castleManifest),'42faec9384d467b6.png'));
    }
  }
  const context={};context.window=context;
  for(const path of ['wear-catalog.js','theme/outfit-bodies.js','theme/outfit-materials.js','theme/appearance-data.js','theme/wardrobe-details.js','theme/action-catalog.js','site/ballroom-gala.js']){
    runInNewContext(await readFile(path,'utf8'),context,{filename:path});
  }
  const motions=context.playerMotionCatalog;
  for(const song of catalog.songs){
    add(song.audio);add(song.poster);
    if(song.source.camera?.[0])add('originals/'+song.source.camera[0]);
    for(const sex of ['male','female'])for(const anim of [song.lead,song.follow]){
      const key=motions.keys[sex][anim];
      if(!motions.bundles[key])throw Error('舞姿缺失 '+sex+' '+anim);
      add(motions.bundles[key]);
    }
  }
  const styles=runInNewContext('ballroomGalaStyles',context);
  const hairIds=new Set(styles.flatMap(s=>[s.male[1],s.female[1]]));
  for(const [,male,female] of runInNewContext('ballroomClassicStyles',context)){hairIds.add(male);hairIds.add(female)}
  const keyPattern=/"([a-z][0-9a-f]{16})"/g;
  function wearKeys(value){
    for(const [,key] of value.matchAll(keyPattern)){
      add(context.materialResources[key]||context.faceRuntime.resources[key]||'editable/wear/'+key+'.js');
    }
  }
  for(const item of context.wearItems){
    const body=context.outfitBodies[item.g];
    if(item.s===3&&item.m&&body||hairIds.has(item.id)){
      wearKeys(JSON.stringify([item.m,item.t,body]));
    }
    if(item.s===2&&/\/(male_body_01_03|female_body_02_01)\.gim$/.test(item.g)){
      const family=item.faceFamily||dirname(item.g);
      wearKeys(JSON.stringify([item.m,item.t,item.faceShape,context.faceRuntime.faces[family],context.detailAssets.faces[family]]));
    }
  }
  // Dance uses dress effects only. Wand textures belong to the full archive.
  const fxPath='local/outfit-fx-catalog.js';
  const {items,effects,stats}=runInNewContext(await readFile(fxPath,'utf8'),context);
  const fx=JSON.stringify({items,effects,stats});
  pending.delete(fxPath);
  await write(fxPath,'window.outfitFxCatalog='+fx+';');
  for(const [,path] of fx.matchAll(/"(editable\/(?:textures|models)\/[^"]+)"/g))add(path);
  async function copy(path){
    const source=await file('/'+path);
    if(!source)throw Error('缺少舞会资源 '+path);
    const destination=join(out,path);
    await mkdir(dirname(destination),{recursive:true});
    if(path==='local/magic-theme.css'){
      const css=await readFile(source,'utf8');
      await write('../ui/magic-theme.css',css.replace(/url\('\/(archive|pictures|sprites)\/([^']+)'\)/g,(_,dir,name)=>{
        add(dir+'/'+name);return "url('../dance/"+dir+'/'+name+"')";
      }));
    }else{
      if((await stat(source)).size>25*1024*1024)throw Error('舞会文件超过 25 MiB '+path);
      await cp(source,destination);
    }
    if(path.endsWith('.glb')){
      const bytes=await readFile(source);
      const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      for(const r of [...gltf.images||[],...gltf.buffers||[]])if(r.uri&&!r.uri.startsWith('data:'))add(posix.join(dirname(path),decodeURIComponent(r.uri)));
    }
    if(path.startsWith('editable/wear/m')||path.startsWith('theme/appearance-assets/m'))wearKeys(await readFile(source,'utf8'));
  }
  while(pending.size){
    const batch=[...pending].slice(0,12);
    for(const path of batch){pending.delete(path);copied.add(path)}
    await Promise.all(batch.map(copy));
  }
  // Keep the deferred scripts and their loader in sync across cached releases.
  // These nested imports otherwise retain their old URLs across Pages deployments.
  for(const [parent,child] of [['castle-sky-stage.js','castle-sky-groups.mjs'],['ballroom-stages.js','castle-sky-stage.js']]){
    const version=createHash('sha256').update(await readFile(join(out,'local',child))).digest('hex').slice(0,12);
    const path='local/'+parent;
    await write(path,(await readFile(join(out,path),'utf8')).replace('./'+child,'./'+child+'?v='+version));
  }
  const versions=new Map();
  for(const [,path] of html.matchAll(/(?:src|href)="([^"#]+\.(?:css|js))"/g)){
    const bytes=await readFile(join(out,path));
    versions.set(path,createHash('sha256').update(bytes).digest('hex').slice(0,12));
  }
  await write('index.html',html.replace(/(src|href)="([^"#]+\.(?:css|js))"/g,
    (_,attr,path)=>attr+'="'+path+'?v='+versions.get(path)+'"'));
  console.log('舞会已写入 '+out+'，共 '+(generated.size-1)+' 张谱面、'+copied.size+' 个引用资源。');
}
