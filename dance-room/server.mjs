import {loadBallroom, serveAsset} from './ballroom.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {DanceRooms} from './rooms.mjs';

const files=new Map([['/','ballroom.html'],['/index.html','ballroom.html'],['/practice','index.html'],['/mobile.css','mobile.css'],['/style.css','style.css'],['/app.mjs','app.mjs'],['/game.mjs','game.mjs'],['/audio.mjs','audio.mjs']]);
files.set('/partners.js','partners.js');
files.set('/hit-sounds.js','hit-sounds.js');
for(const name of ['perfect-a','perfect-b','great','good']){
  const file='hit-sounds/'+name+'.wav';
  files.set('/'+file,file);
}
const types={js:'text/javascript; charset=utf-8',wav:'audio/wav',html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',mjs:'text/javascript; charset=utf-8'};
const body=async req=>{let data='';for await(const chunk of req){data+=chunk;if(data.length>8192)throw Error('请求过大');}return JSON.parse(data||'{}');};
const json=(res,code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
export function createServer(){
  let ballroom;
  const rooms=new DanceRooms();
  const flush=r=>{
    const data='data: '+JSON.stringify(rooms.snapshot(r))+'\n\n';
    for(const p of r.players.values())if(p.stream&&!p.stream.destroyed)p.stream.write(data);
    r.dirty=false;
  };
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');
    try{
      if(req.method==='GET'&&u.pathname==='/api/time')return json(res,200,{now:Date.now()});
      if(req.method==='POST'&&u.pathname==='/api/join'){
        const p=rooms.join(await body(req));
        return json(res,200,{id:p.id,session:p.session,room:rooms.snapshot(p.room)});
      }
      if(u.pathname==='/api/events'&&req.method==='GET'){
        const p=rooms.sessions.get(u.searchParams.get('session'));if(!p)return json(res,401,{error:'会话已过期'});
        p.stream?.end();p.stream=res;p.connected=true;p.lastSeen=Date.now();p.room.dirty=true;
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
        res.write(': connected\n\n');flush(p.room);
        res.on('close',()=>{if(p.stream===res){p.stream=null;p.connected=false;p.lastSeen=Date.now();p.room.dirty=true;if(p.pair){const pair=p.room.pairs.get(p.pair);if(pair?.phase==='lobby')pair.ready=[];}}});
        return;
      }
      if(u.pathname==='/api/action'&&req.method==='POST'){
        const a=await body(req);const p=rooms.sessions.get(a.session);
        if(!p||!p.connected)return json(res,401,{error:'连接已失效，请重新入场'});
        if(a.type==='leave'){p.stream?.end();rooms.remove(p);}
        else rooms.action(p,a);
        return json(res,200,{ok:true});
      }
      if(['GET','HEAD'].includes(req.method)&&files.has(u.pathname)){
        const filename=files.get(u.pathname),content=await readFile(new URL('./public/'+filename,import.meta.url));
        res.writeHead(200,{'Content-Type':types[filename.split('.').pop()],'Cache-Control':'no-cache'});return res.end(req.method==='HEAD'?undefined:content);
      }
      if (['GET','HEAD'].includes(req.method)) {
        ballroom ??= loadBallroom().catch(error=>{ballroom=null;throw error});
        const assets=await ballroom, path=decodeURIComponent(u.pathname);
        if (assets.generated.has(path)) {
          res.writeHead(200,{'Content-Type':'application/json'});
          return res.end(req.method==='HEAD'?undefined:assets.generated.get(path));
        }
        const file=await assets.file(path);
        if(file)return await serveAsset(req,res,file);
      }
      json(res,404,{error:'Not found'});
    }catch(err){if(!res.headersSent)json(res,400,{error:err.message});else res.end();}
  });
  const timer=setInterval(()=>{rooms.tick();for(const r of rooms.rooms.values())if(r.dirty)flush(r);},50);
  const heartbeat=setInterval(()=>{for(const p of rooms.sessions.values())p.stream?.write(': heartbeat\n\n');},15000);
  server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);});
  return {server,rooms};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const {server}=createServer();
  const port=Number(process.env.PORT||4188),host=process.env.HOST||'0.0.0.0';
  server.listen(port,host,()=>console.log('星拍舞厅： http://localhost:'+port+' （监听 '+host+'）'));
}
