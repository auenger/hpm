import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS,LEVELS,chartFor,Round} from '../public/game.mjs';
import {DanceRooms} from '../rooms.mjs';
import {createServer} from '../server.mjs';

test('all original charts are deterministic, valid and increasingly dense',()=>{
 for(const track of TRACKS){
  let count=0;
  for(const level of LEVELS){
   const c=chartFor(track.id,level.id);assert.deepEqual(c,chartFor(track.id,level.id));
   assert.ok(c.notes.length>count);count=c.notes.length;
   assert.ok(c.notes.every((n,i)=>n.id===i&&n.time<c.duration&&level.keys.includes(n.key)&&(!i||n.time>=c.notes[i-1].time)));
  }
 }
});
test('perfect play produces full score; duplicate hits cannot score twice',()=>{
 const c=chartFor('comet',5),r=new Round(c);
 for(const n of c.notes){const result=r.hit(n.key,n.time);assert.equal(result.grade,'Perfect');}
 assert.equal(r.score,c.notes.length*1000);
 assert.equal(r.summary().accuracy,1);
 assert.equal(r.hit(c.notes[0].key,c.notes[0].time),null);
});
test('timing boundaries and misses',()=>{
 const c=chartFor('moonrise',1),r=new Round(c),[a,b,d,e]=c.notes;
 assert.equal(r.hit(a.key,a.time-.5),null);
 assert.equal(r.hit(a.key,a.time+.04).grade,'Perfect');
 assert.equal(r.hit(b.key,b.time+.10).grade,'Great');
 assert.equal(r.hit(d.key,d.time+.18).grade,'Good');
 assert.equal(r.combo,3);r.advance(e.time+.3);
 assert.equal(r.counts.Miss,1);assert.equal(r.combo,0);r.advance(Infinity);
 assert.equal(r.summary().done,c.notes.length);
});
test('future multiplayer room supports independent pairs and synchronized start',()=>{
 let now=100000;const rooms=new DanceRooms(()=>now);
 const a=rooms.join({name:'A'}),b=rooms.join({name:'B',code:a.room.code}),c=rooms.join({name:'C',code:a.room.code}),d=rooms.join({name:'D',code:a.room.code});
 for(const p of [a,b,c,d])p.connected=true;
 rooms.action(a,{type:'invite',to:b.id});rooms.action(b,{type:'accept',id:[...a.room.invites.keys()][0]});
 rooms.action(c,{type:'invite',to:d.id});rooms.action(d,{type:'accept',id:[...a.room.invites.keys()][0]});
 assert.notEqual(a.pair,c.pair);
 rooms.action(a,{type:'configure',track:'blue-hour',difficulty:3});
 rooms.action(a,{type:'ready'});rooms.action(b,{type:'ready'});
 const pair=a.room.pairs.get(a.pair);assert.equal(pair.startAt,now+3200);assert.equal(pair.phase,'playing');
 const note=chartFor('blue-hour',3).notes[0];now=pair.startAt+note.time*1000;
 rooms.action(a,{type:'hit',key:note.key,at:now});rooms.action(b,{type:'hit',key:note.key,at:now});
 assert.equal(pair.rounds.get(a.id).score,1000);assert.equal(pair.rounds.get(b.id).score,1000);
 assert.equal(a.room.pairs.get(c.pair).phase,'lobby');
 now=pair.endAt+500;rooms.tick();assert.equal(pair.phase,'finished');
});
test('standalone ballroom serves native charts, ranged audio and the practice room',async()=>{
 const {server}=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const base='http://127.0.0.1:'+server.address().port;
  for(const path of ['/','/game.mjs','/audio.mjs','/app.mjs','/style.css'])assert.equal((await fetch(base+path)).status,200);
  assert.match(await (await fetch(base)).text(),/data-standalone/);
  assert.match(await (await fetch(base+'/practice')).text(),/舞池已就绪/);
  const catalog=await (await fetch(base+'/ballroom/catalog.json')).json();
  for(const song of catalog.songs.filter(s=>!s.choreography)){
   assert.ok(song.charts.length,song.title);
   for(const {count,path} of song.charts){
    const chart=await (await fetch(base+'/'+path)).json();
    assert.equal(chart.songId,song.id);assert.equal(chart.notes.length,count);
    assert.ok(chart.notes.every((n,i)=>Number.isFinite(n.time)&&n.time<song.duration&&(!i||n.time>=chart.notes[i-1].time)));
   }
  }
  const waltz=await (await fetch(base+'/ballroom/charts/101.json')).json();
  assert.equal(waltz.notes.length,61);assert.equal(waltz.notes[0].time,4.841);
  const audio=await fetch(base+'/'+catalog.songs[0].audio,{headers:{Range:'bytes=4-11'}});
  assert.equal(audio.status,206);assert.equal((await audio.arrayBuffer()).byteLength,8);
  assert.equal((await fetch(base+'/package.json')).status,404);
  assert.equal((await fetch(base+'/api/time')).status,200);
 }finally{await new Promise(r=>server.close(r));}
});
