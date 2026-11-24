import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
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
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
await cp('site',out,{recursive:true});
await cp('LICENSE',out+'/LICENSE.txt');
await cp('theme/card-gallery.js',out+'/card-gallery.js');
await cp('vendor/three',out+'/vendor/three',{recursive:true});
await cp('theme',out+'/theme',{recursive:true,filter:p=>!p.endsWith('/previews')});
for(const file of ['workshop.js','wear-catalog.js','makeup-catalog.js'])await cp(file,out+'/'+file);
await writeFile(out+'/theme/wear-http.js','window.wearURLs={};\n');
let dorm=await readFile('index.html','utf8');
dorm=dorm.replace('collection.html?group=剧情与任务','materials.html?group=剧情与任务').replace('collection.html?group=魔咒卡牌','cards.html').replace('collection.html?group=卡牌与回响','cards.html').replaceAll('href="collection.html"','href="materials.html"');
await writeFile(out+'/dorm.html',dorm.replace('</title>','</title><link rel="icon" href="favicon.ico" sizes="32x32"><link rel="apple-touch-icon" sizes="180x180" href="icons/icon-180.png"><link rel="manifest" href="site.webmanifest"><link rel="canonical" href="https://hpm.pub/dorm.html">'));
await writeFile(out+'/collection.html','<!doctype html><meta charset="utf-8"><title>回忆素材馆</title><script>location.replace("materials.html"+location.search+location.hash)</script><a href="materials.html">打开素材馆</a>');
await writeFile(out+'/theme/dorm.js',(await readFile('theme/dorm.js','utf8')).replace("const profile=type==='profile';","if(type==='archive'){location.href='materials.html';return}const profile=type==='profile';"));
const packs=Object.entries({...JSON.parse(await readFile('scripts/runtime-assets.json','utf8')),...JSON.parse(await readFile('scripts/media-assets.json','utf8'))});
let next=0;await Promise.all(Array.from({length:3},async()=>{while(next<packs.length)await unpack(packs[next++])}));
// Omit archives, editor projects and raw exports from the display-only site.
for(const path of ['originals','editable/skeletons','workshop-data.js','volumes.js','materials.js','编辑说明.md'])await rm(out+'/'+path,{recursive:true,force:true});
async function removeExports(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+entry.name;if(entry.isDirectory())await removeExports(path);else if(/\.(zip|blend|npk|skeleton|rawanimation)$/i.test(entry.name))await rm(path);}}
await removeExports(out);
console.log('仅展示站点已生成到 dist/；素材包与导出文件不对外提供。');
