import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const gradient={addColorStop(){}},ctx=new Proxy({}, {get:(_,name)=>name==='createRadialGradient'?()=>gradient:()=>{}});
const context=vm.createContext({document:{createElement:()=>({getContext:()=>ctx})},console});context.window=context;
vm.runInContext(read('vendor/three/three.min.js'),context);
vm.runInContext(read('local/architecture-stages.js'),context);
const {LocalArchitecture:arch,THREE:T}=context;
const room=JSON.parse(read('local/ballroom-venues.json')).find(x=>x.id==='celestial-assembly');
test('the original hall is a full architectural model, not an exhibit layout',()=>{
 assert.equal(room.layout,'architectural-hall');assert.ok(existsSync(new URL(room.preview,root)));
 const hall=arch.build();assert.equal(hall.userData.originalArchitecture,true);assert.equal(hall.userData.walkObstacles.length,12);
 const bounds=new T.Box3().setFromObject(hall);
 assert.ok(bounds.max.x-bounds.min.x>=280);assert.ok(bounds.max.z-bounds.min.z>=300);assert.ok(bounds.max.y>=140);
 assert.ok(hall.children.length<65,'static architecture is batched by material');
 const vertices=hall.children.reduce((total,o)=>total+o.geometry.attributes.position.count,0);assert.ok(vertices>150000);
});
test('collision keeps wizard on the floor, outside pillars and fountain, within solid walls',()=>{
 const hall=arch.build(),{walkBounds,walkObstacles,cameraBounds}=hall.userData,origin=new T.Vector3();
 const constrain=(x,z)=>arch.constrainWalk(new T.Vector3(x,15,z),walkBounds,walkObstacles,origin);
 assert.deepEqual(Array.from(constrain(0,0).toArray()),[0,0,0]);assert.deepEqual(Array.from(constrain(120,27).toArray()),[120,0,27]);
 assert.deepEqual(Array.from(constrain(500,-500).toArray()),[128,0,-142]);
 for(const obstacle of walkObstacles){const point=constrain(obstacle.x,obstacle.z);assert.ok(Math.hypot(point.x-obstacle.x,point.z-obstacle.z)>=obstacle.radius-.001)}
 assert.deepEqual(Array.from(arch.constrainCamera(new T.Vector3(600,800,-500),cameraBounds).toArray()),[134,133,-148]);
 const near=new T.Vector3(-91,20,-85),subject=new T.Vector3(-108,5,-31);arch.constrainCamera(near,cameraBounds,subject,walkObstacles);assert.ok(near.distanceTo(subject)>=28,'camera chooses a clear alternate angle when a pillar blocks the subject');const adjusted=near.clone();arch.constrainCamera(near,cameraBounds,subject,walkObstacles);assert.ok(near.distanceTo(adjusted)<1e-6,'camera settles on a clear stable orbit');
});
