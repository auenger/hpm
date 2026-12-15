import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'../out');
const film='HPM-霍格沃茨纪念册-抖音竖屏.mp4';
const types={'.mp4':'video/mp4','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.srt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
http.createServer(async(req,res)=>{
  try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
    if(!name){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(`<!doctype html><meta charset="utf-8"><title>HPM · 宿舍开场版宣传片</title><style>body{margin:0;padding:24px;background:#0b121c;color:#f6ecd5;font:16px system-ui;display:flex;justify-content:center;gap:30px}video{height:calc(100vh - 48px);max-width:65vw;border:1px solid #665538}aside{max-width:300px}a{color:#e4c47e}p{line-height:1.8}</style><video id="film" src="/${encodeURIComponent(film)}" controls playsinline preload="auto"></video><aside><h2>霍格沃茨纪念册</h2><p>宿舍开场版 · 角色与换装优先</p><p>68 秒 · 1080 × 1920 · 30 fps<br>配乐：华尔兹：飞翔天际</p><p><a href="/${encodeURIComponent(film)}" download>下载宣传片 MP4</a></p><p><a href="/${encodeURIComponent('HPM-抖音封面.png')}" download>下载竖屏封面</a></p><p><a href="https://hpm.pub/">hpm.pub</a><br><a href="https://github.com/auenger/hpm">GitHub · auenger/hpm</a></p></aside>`);return}
    if(name!==path.basename(name)){res.writeHead(403).end();return}
    const file=path.join(root,name),info=await stat(file);if(!info.isFile()){res.writeHead(404).end();return}
    let start=0,end=info.size-1,status=200;
    const headers={'Content-Type':types[path.extname(name)]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
    if(req.headers.range){
      const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if(!match){res.writeHead(416).end();return}
      start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));
      if(start>end){res.writeHead(416).end();return}
      status=206;headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
    }
    headers['Content-Length']=end-start+1;res.writeHead(status,headers);
    if(req.method==='HEAD'){res.end();return}
    const stream=createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.pipe(res);
  }catch{res.writeHead(404).end()}
}).listen(4191,'127.0.0.1',()=>console.log('HPM video preview: http://127.0.0.1:4191/'));
