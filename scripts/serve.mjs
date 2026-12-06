import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat,realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const repo=fileURLToPath(new URL('../',import.meta.url));
const local=process.argv.includes('--archive');
const root=await realpath(local?repo:resolve(repo,'dist'));
const port=Number(process.env.PORT||(local?4177:4178));
const mime={'.mjs':'text/javascript; charset=utf-8','.wav':'audio/wav','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webp':'image/webp','.glb':'model/gltf-binary','.mp4':'video/mp4','.mp3':'audio/mpeg','.ttf':'font/ttf'};
const trialFireworks = new Map();
function trialGroups() {
  const sums = new Map();
  for (const {house} of trialFireworks.values()) sums.set(house, (sums.get(house) || 0) + 1);
  return Array.from(sums, ([house,total]) => ({house,total,country:'',province:''}));
}
http.createServer(async(req,res)=>{
 try{
   if (req.url === '/api/fireworks?groups=1') {
     res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({groups:trialGroups()})); return;
   }
   const requestURL = new URL(req.url,'http://localhost');
   if (requestURL.pathname === '/api/fireworks') {
     if (req.method === 'POST') {
       let body = '';
       for await (const chunk of req) { body += chunk; if (body.length > 500) { res.writeHead(413).end(); return; } }
       const { eventId,house,pattern } = JSON.parse(body);
       if (typeof eventId !== 'string') { res.writeHead(400).end(); return; }
       if (!trialFireworks.has(eventId)) trialFireworks.set(eventId,{eventId,house:house||'',pattern:pattern||'',seq:trialFireworks.size+1,time:Date.now()});
     } else if (req.method !== 'GET') { res.writeHead(405).end(); return; }
     res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
     const since = requestURL.searchParams.get('since');
     const events = since === null ? [] : [...trialFireworks.values()].filter(e=>e.seq>Number(since)&&Date.now()-e.time<=30000).slice(-8).map(({seq,eventId,pattern})=>({seq,eventId,pattern}));
     res.end(JSON.stringify({ total:trialFireworks.size, groups:trialGroups(), scope:'local', cursor:trialFireworks.size, events })); return;
   }
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
   let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(path.endsWith('/'))path+='index.html';
   if(path.split('/').some(s=>s.startsWith('.'))){res.writeHead(404).end();return}
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
   const info=await stat(file);if(!info.isFile()){res.writeHead(404).end();return}
   const headers={'Content-Type':mime[extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
   let start=0,end=info.size-1,status=200;
   if(req.headers.range){
     const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
     if(!m||(!m[1]&&!m[2])){res.writeHead(416,{'Content-Range':'bytes */'+info.size}).end();return}
     start=m[1]?Number(m[1]):Math.max(0,info.size-Number(m[2]));
     end=m[1]&&m[2]?Math.min(end,Number(m[2])):end;
     if(start>end||start>=info.size){res.writeHead(416,{'Content-Range':'bytes */'+info.size}).end();return}
     status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size
   }
   headers['Content-Length']=Math.max(0,end-start+1);res.writeHead(status,headers);
   if(req.method==='HEAD'||!info.size){res.end();return}
   const stream=createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+port+'/';console.log(url);
 if(process.argv.includes('--open')&&process.platform==='darwin')spawn('open',[url],{stdio:'ignore'})
});
