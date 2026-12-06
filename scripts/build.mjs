import { prepareHostedAssets } from './hosted-assets.mjs';
import { buildDanceSite } from '../dance-room/static-build.mjs';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const unzip=promisify(execFile);
const out='dist';
async function exists(p){try{await access(p);return true}catch{return false}}
async function digest(path){
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
 return hash.digest('hex')
}
async function unpack([name,expected]){
 const cache='.asset-cache/'+name,local='release-build/runtime/'+name;
 const path=await exists(local)?local:cache;
 if(!await exists(path)||await digest(path)!==expected)throw Error('资源包未在本地准备好或校验失败：'+name+'。公开下载已关闭，构建不会从网络获取素材。');
 await unzip('unzip',['-qo',path,'-d',out]);
 console.log('已准备 '+name)
}
await prepareHostedAssets();
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
// Build and audit the public galleries before adding the isolated dance entry.
const publicFiles=['index.html','home.css','fireworks.css','fireworks.js','firework-show.js','firework-catalog.js','cards.html','museum.css','museum.js','materials.html','memories.css','memories.js','rights.html','favicon.ico','site.webmanifest','_routes.json','hero.webp'];
for(const name of publicFiles)await cp('site/'+name,out+'/'+name);
for(const name of ['icons','scenes','crests','fireworks','art'])await cp('site/'+name,out+'/'+name,{recursive:true});
await cp('LICENSE',out+'/LICENSE.txt');
await cp('theme/card-gallery.js',out+'/card-gallery.js');
await writeFile(out+'/collection.html','<!doctype html><meta charset="utf-8"><title>回忆素材馆</title><script>location.replace("materials.html"+location.search+location.hash)</script><a href="materials.html">打开素材馆</a>');
await writeFile(out+'/404.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>页面暂未开放</title><style>body{margin:12vh auto;padding:24px;max-width:40em;font:16px/1.8 system-ui;background:#f4efe3;color:#332c29}a{color:inherit;margin-right:24px}</style><h1>这个页面暂未开放</h1><p>可以回到首页，或继续翻看熟悉的画面。</p><a href="/">回到首页</a><a href="/materials.html">翻阅回忆</a></html>');
const data={window:{}};
runInNewContext(await readFile('site/catalog.js','utf8'),data);
const cards=data.window.spellCards.map(card=>({...card,media:card.media.filter(item=>['图片','GIF'].includes(item[0])).map(item=>item.slice(0,3))}));
await writeFile(out+'/catalog.js','window.spellCards='+JSON.stringify(cards)+';\n');
const memories=JSON.parse(await readFile('site/memory-catalog.json','utf8')).filter(item=>['图片','GIF'].includes(item.kind));
await writeFile(out+'/memory-catalog.json',JSON.stringify(memories));
// Returning visitors may still have the previous gallery scripts cached.
// Version the data and page dependencies so each build loads a matching set.
const memoryVersion=(await digest(out+'/memory-catalog.json')).slice(0,12);
await writeFile(out+'/memories.js',(await readFile(out+'/memories.js','utf8')).replace("'memory-catalog.json'",`'memory-catalog.json?v=${memoryVersion}'`));
const dependencies=[...publicFiles.filter(name=>/\.(js|css)$/.test(name)),'catalog.js','card-gallery.js'];
const versions=new Map(await Promise.all(dependencies.map(async name=>[name,(await digest(out+'/'+name)).slice(0,12)])));
for(const name of publicFiles.filter(name=>name.endsWith('.html'))){
 const html=await readFile(out+'/'+name,'utf8');
 await writeFile(out+'/'+name,html.replace(/\b(src|href)="([^"?#]+\.(?:js|css))"/g,(match,attr,file)=>versions.has(file)?`${attr}="${file}?v=${versions.get(file)}"`:match));
}
const packs=Object.entries(JSON.parse(await readFile('scripts/media-assets.json','utf8')));
let next=0;await Promise.all(Array.from({length:3},async()=>{while(next<packs.length)await unpack(packs[next++])}));
await rm(out+'/memory/audio',{recursive:true,force:true});
for(const entry of await readdir(out,{recursive:true})){
 if(/\.(glb|gltf|blend|zip|npk|mesh|skeleton|rawanimation|mp3|mp4|wav|ogg|ttf|otf)$/i.test(entry))throw Error('Public gallery contains an unexpected resource: '+entry);
}
await buildDanceSite(out+'/dance');
console.log('首页、卡册、图片/GIF 素材馆及舞会已生成。');
