import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const gradient={addColorStop(){}},ctx=new Proxy({}, {get:(_,name)=>name==='createRadialGradient'||name==='createLinearGradient'?()=>gradient:()=>{}});
const con=vm.createContext({document:{createElement:()=>({getContext:()=>ctx})},console});con.window=con;
for(const path of ['vendor/three/three.min.js','local/architecture-stages.js','local/exploration-stages.js'])vm.runInContext(read(path),con);
const {LocalExploration:E,LocalArchitecture:A,THREE:T}=con,worlds=JSON.parse(read('local/exploration-worlds.json')),venues=JSON.parse(read('local/ballroom-venues.json'));
function build(room){
 const world=E.buildGeometry(room);
 for(const p of room.props){assert.ok(existsSync(new URL(p.url,root)),p.url);const scale=p.height/Math.max(.01,p.size[1]),radius=p.collisionRadius??Math.min(12,Math.max(p.size[0],p.size[2])*scale*.42);if(radius>0.8)for(const [x,,z] of p.placements)world.data.walkObstacles.push({x,z,radius,height:p.height})}
 return world
}
test('three exploration worlds are independent from the dance venue catalogue',()=>{
 assert.equal(worlds.length,3);for(const room of worlds){assert.equal(room.layout,'exploration-world');assert.ok(!venues.some(v=>v.id===room.id));const {root:scene,data}=build(room);assert.ok(data.originalWorld);assert.ok(data.walkRects.length>4);assert.ok(data.walkObstacles.length>0);assert.ok(E.walkable(new T.Vector3(...room.spawn),data),room.id+' spawn');
 const bb=new T.Box3().setFromObject(scene);assert.ok(bb.max.z-bb.min.z>250,room.id);A.batch(scene);assert.ok(scene.children.length<80,room.id+' draw calls');
 }
});
test('all named destinations are walkable and routes link them without crossing walls',()=>{
 for(const room of worlds){const {data}=build(room);let start=new T.Vector3(...room.spawn);for(const p of room.places){
  const goal=new T.Vector3(p.x,0,p.z);assert.ok(E.walkable(goal,data),room.id+' '+p.title+' is blocked');
  const route=E.route(start,goal,data);assert.ok(route.length,room.id+' '+p.title+' cannot be reached');
  assert.ok(route.at(-1).distanceTo(goal)<.1,room.id+' '+p.title+' destination');
  let cursor=start;for(const target of route){const length=cursor.distanceTo(target);for(let i=1;i<=Math.max(1,Math.ceil(length));i++)assert.ok(E.walkable(cursor.clone().lerp(target,i/Math.max(1,Math.ceil(length))),data),room.id+' '+p.title+' path collision');cursor=target}
  start=goal;
 }}
});
test('village river is not walkable except at the bridge; open shop interiors are reachable',()=>{
 const village=build(worlds.find(w=>w.theme==='village')).data;
 assert.equal(E.walkable({x:81,z:-55},village),false);assert.equal(E.walkable({x:81,z:12},village),true);
 const street=build(worlds.find(w=>w.theme==='street')).data;assert.equal(street.indoorRegions.length,3);
 const start=new T.Vector3(0,0,-109),dest=new T.Vector3(-63,0,-109);assert.ok(E.route(start,dest,street).length);
 const blocked=new T.Vector3(0,0,-109);assert.ok(E.move(blocked,new T.Vector3(-61,0,-70),street).distanceTo(blocked)<70);
});
