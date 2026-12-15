import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const context=vm.createContext({});vm.runInContext(read('site/duel-core.js'),context);
const {DuelSimulation,circleHit}=context.DuelCore;
const catalog=JSON.parse(read('site/duel/catalog.json'));
const stone=JSON.parse(read('site/duel/stone.json'));
const make=()=>new DuelSimulation(catalog.cards,stone.rules);
const advance=(sim,seconds,step=1/60)=>{for(let t=0;t<seconds-1e-8;t+=step)sim.advance(Math.min(step,seconds-t))};

test('fire applies four area ticks and the combat outcome is independent of render rate',()=>{
 const outcomes=[];
 for(const rate of [30,60,144]){
  const s=make();assert.ok(s.cast('1113',{x:-43,z:4}).ok);advance(s,4,1/rate);
  outcomes.push(JSON.stringify({stats:s.stats,hp:s.targets.map(t=>t.hp)}));assert.equal(s.stats.hits,12);assert.equal(s.stats.damage,324)
 }
 assert.equal(new Set(outcomes).size,1)
});
test('a directional bolt hits at most once per target and bounces through the nearby group',()=>{
 const s=make();s.cast('1012',s.targets[0]);advance(s,4);
 assert.equal(s.stats.hits,3);assert.equal(s.stats.damage,234);assert.ok(s.targets.every(t=>t.hp===422));assert.equal(s.projectiles.length,0);
 const miss=make();miss.cast('1012',{x:90,z:70});advance(miss,4);assert.equal(miss.stats.hits,0)
});
test('swept collision chooses the first intersection and cannot tunnel through targets',()=>{
 assert.equal(circleHit({x:0,z:0},{x:100,z:0},{x:50,z:0},5),.45);
 assert.equal(circleHit({x:0,z:0},{x:100,z:0},{x:50,z:10},5),null);
 const s=make();s.targets[0].x=25;s.targets[0].z=0;s.targets[1].x=-25;s.targets[1].z=0;
 s.spawn('bolt',{x:66,z:0},{x:-90,z:0},{speed:10000});s.advance(1/60);
 assert.equal(s.targets[0].hp,422);assert.equal(s.targets[1].hp,500)
});
test('shield intercepts an incoming spell before player damage; leaving it exposes the player',()=>{
 const s=make();s.cast('1081');advance(s,.5);const hp=s.player.hp;
 s.spawn('enemy',{x:-50,z:0},s.player);advance(s,2);
 assert.equal(s.player.hp,hp);assert.equal(s.stats.blocked,40);
 s.player.z=65;s.spawn('enemy',{x:-50,z:65},s.player);advance(s,2);
 assert.equal(s.player.hp,hp-40);assert.equal(s.stats.blocked,40);
 advance(s,10);assert.equal(s.shield,null)
});
test('invalid, concurrent, paused and unaffordable casts do not spend mana',()=>{
 const s=make();s.unlimited=false;s.player.mp=3;
 assert.equal(s.cast('1113',{x:0,z:0}).ok,false);assert.equal(s.player.mp,3);
 s.player.mp=10;assert.equal(s.cast('1113',{x:NaN,z:0}).ok,false);assert.equal(s.player.mp,10);
 s.cast('1113',{x:-40,z:0});assert.equal(s.player.mp,6);assert.equal(s.cast('1012',{x:0,z:0}).ok,false);assert.equal(s.player.mp,6);
 s.setPaused(true);const time=s.time;advance(s,2);assert.equal(s.time,time);assert.equal(s.cast('1081').ok,false)
});
test('reset discards delayed impacts, projectiles, shields and counters while preserving settings',()=>{
 const s=make();s.retaliate=true;s.unlimited=false;s.cast('1113',{x:-43,z:4});advance(s,.3);s.reset();s.retaliate=false;advance(s,4);
 assert.equal(s.stats.damage,0);assert.equal(s.stats.casts,0);assert.equal(s.projectiles.length,0);assert.equal(s.scheduled.length,0);assert.equal(s.shield,null);assert.equal(s.unlimited,false)
});
test('movement obeys the friendly half and target respawn never inflates damage totals',()=>{
 const s=make();s.moveTo({x:-1000,z:1000});advance(s,10);
 assert.ok(s.player.x>=4&&s.player.z<=71);const target=s.targets[0];target.hp=10;s.damage(target,78,'bolt');assert.equal(s.stats.damage,10);assert.equal(target.hp,0);
 s.damage(target,78,'bolt');assert.equal(s.stats.hits,1);advance(s,3.1);assert.equal(target.hp,500);assert.equal(s.stats.damage,10)
});
test('all prototype resources are local, native motions cover both rigs, and the scene is self contained',()=>{
 const fx=JSON.parse(read('site/duel/effects.json'));
 for(const effect of Object.values(fx))for(const layer of effect.layers)for(const p of [layer.mesh,layer.texture?.url].filter(Boolean))assert.ok(statSync(new URL('site/'+p,root)).size>0,p);
 for(const sex of ['male','female']){const motions=JSON.parse(read('site/duel/motions-'+sex+'.json'));for(const c of catalog.cards)assert.ok(motions[c.action],sex+' '+c.action)}
 for(const c of catalog.cards)assert.ok(statSync(new URL('site/'+c.art,root)).size>0);
 const data=readFileSync(new URL('site/'+catalog.scene,root));assert.ok(data.length<25*1024*1024);assert.equal(data.readUInt32LE(0),0x46546c67);
 const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));assert.ok(gltf.nodes.length>=20);assert.ok(gltf.images.every(x=>x.bufferView!==undefined&&!x.uri))
});

test('a depleted shield cannot swallow another projectile in the same tick',()=>{
 const s=make();s.cast('1081');advance(s,.5);s.shield.hp=10;
 for(let i=0;i<2;i++)s.spawn('enemy',{x:30,z:0},s.player,{speed:10000});
 s.advance(1/60);assert.equal(s.stats.blocked,10);assert.equal(s.shield,null);assert.equal(s.player.hp,960)
});

test('native effects animate their atlases and finish cleanly with the vendored Three.js runtime',()=>{
 const ctx=vm.createContext({});ctx.window=ctx;
 for(const file of ['vendor/three/three.min.js','site/duel-fx.js'])vm.runInContext(read(file),ctx);
 const T=ctx.THREE,scene=new T.Scene(),fx=new ctx.NativeDuelFX(scene);
 fx.catalog=JSON.parse(read('site/duel/effects.json'));
 for(const effect of Object.values(fx.catalog))for(const layer of effect.layers){
  if(layer.mesh&&!fx.geometries.has(layer.mesh))fx.geometries.set(layer.mesh,new T.PlaneGeometry(2,2));
  if(layer.texture&&!fx.textures.has(layer.texture.url))fx.textures.set(layer.texture.url,new T.Texture())
 }
 for(const name of Object.keys(fx.catalog))fx.spawn(name,new T.Vector3(),{duration:1});
 fx.update(.2);
 const sheet=fx.effects.find(e=>e.name==='fireHit').parts.find(p=>p.layer.params.u===8&&p.layer.params.v===4);
 assert.equal(sheet.mat.map.repeat.x,1/8);assert.equal(sheet.mat.map.repeat.y,1/4);
 for(let i=0;i<240;i++)fx.update(1/60);
 assert.equal(fx.effects.length,0);assert.equal(fx.particles.length,0);assert.equal(scene.children.length,0);
 fx.spawn('shieldIdle',new T.Vector3(),{duration:12});fx.update(.5);fx.clear();assert.equal(scene.children.length,0);fx.dispose()
});

test('stone card spends six mana, summons a pair after release, and rejects enemy-side placement and the unit cap',()=>{
 const s=make();s.unlimited=false;
 assert.equal(s.cast('1002',{x:-20,z:0}).ok,false);assert.equal(s.player.mp,10);
 assert.equal(s.cast('1002',{x:30,z:0}).ok,true);assert.equal(s.player.mp,4);assert.equal(s.units.length,0);
 advance(s,.4);assert.equal(s.units.length,2);assert.deepEqual(Array.from(s.units,u=>u.z),[-25,25]);assert.ok(s.units.every(u=>u.hp===219&&u.phase==='born'));
 s.unlimited=true;advance(s,2);
 for(let i=0;i<2;i++){assert.ok(s.cast('1002',{x:60,z:0}).ok);advance(s,2.1)}
 assert.equal(s.units.length,6);const casts=s.stats.casts;assert.equal(s.cast('1002',{x:30,z:0}).ok,false);assert.equal(s.stats.casts,casts)
});
test('native soldiers wake, walk, strike and repeat their four-attack taunt independently of render rate',()=>{
 const outcomes=[];
 for(const rate of [30,60,144]){
  const s=make();s.cast('1002',{x:30,z:0});advance(s,3,1/rate);assert.equal(s.stats.damage,0);assert.ok(s.units.every(u=>u.phase==='born'));
  advance(s,27,1/rate);assert.ok(s.stats.stoneDamage>=256);assert.ok(s.stats.taunts>=4);assert.ok(s.units.every(u=>u.x<0));
  outcomes.push(JSON.stringify({stats:s.stats,hp:s.targets.map(t=>t.hp),phases:s.units.map(u=>u.phase)}))
 }
 assert.equal(new Set(outcomes).size,1)
});
test('taunt changes enemy targeting and reduces damage by 99 percent only during its duration',()=>{
 const s=make();s.cast('1002',{x:6,z:0});advance(s,.5);const u=s.units[0],attacker=s.targets[0];u.x=-25;u.z=-24;s.player.x=-40;s.player.z=-24;
 assert.equal(s.retaliationTarget(attacker).id,u.id);s.damage(u,40,'enemy');assert.equal(u.hp,218.6);assert.equal(s.stats.damage,0);
 advance(s,4.1);assert.equal(s.retaliationTarget(attacker).id,'player');s.damage(u,40,'enemy');assert.equal(u.hp,178.6)
});
test('a dead soldier cannot finish its pending strike, and resetting clears summoned units and attacks',()=>{
 const s=make();s.cast('1002',{x:6,z:0});advance(s,.5);s.damage(s.units[1],100000,'enemy');
 for(let i=0;i<600&&s.units[0].phase!=='attacking';i++)s.advance(1/60);
 const u=s.units[0];assert.equal(u.phase,'attacking');const before=s.stats.damage;s.damage(u,100000,'enemy');assert.equal(u.phase,'dead');advance(s,5);assert.equal(s.stats.damage,before);assert.equal(s.units.length,0);
 s.cast('1002',{x:6,z:0});advance(s,6);s.reset();advance(s,10);assert.equal(s.units.length,0);assert.equal(s.stats.damage,0);assert.ok(s.targets.every(t=>t.hp===500))
});
test('native camera projects the friendly side on the left in desktop, portrait and landscape layouts',()=>{
 const ctx=vm.createContext({});ctx.window=ctx;for(const f of ['vendor/three/three.min.js','site/duel-camera.js'])vm.runInContext(read(f),ctx);
 const T=ctx.THREE,source=JSON.parse(read('site/duel/camera.json'));
 assert.equal(source.name,'camera_duel_pc_1v1');assert.equal(source.fov,5);
 for(const [w,h,top,bottom] of [[1440,900,90,240],[390,844,80,244],[768,1024,90,240],[844,390,60,165]]){
  const camera=new T.PerspectiveCamera();ctx.DuelCamera.frame(camera,null,source,w,h,{top,bottom});
  const left=new T.Vector3(66,0,0).project(camera),right=new T.Vector3(-42,0,0).project(camera);assert.ok(left.x<right.x);assert.ok(Math.abs(left.y-right.y)<1e-6);
  for(const x of [-94,94])for(const z of [-71,71])for(const y of [0,23]){
   const point=new T.Vector3(x,y,z).project(camera),screenY=(1-point.y)*h/2;
   assert.ok(Math.abs(point.x)<1,`${w}x${h}: horizontal framing`);assert.ok(screenY>top-8&&screenY<h-bottom+8,`${w}x${h}: vertical framing ${screenY}`)
  }
 }
});
test('stone assets embed textures, skin weights and seven full native animation clips',()=>{
 for(const path of stone.parts){
  const bytes=readFileSync(new URL('site/'+path,root)),gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  assert.ok(bytes.length<25*1024*1024);assert.equal(gltf.skins[0].joints.length,40);assert.ok(gltf.images.every(i=>i.bufferView!==undefined&&!i.uri));
  for(const name of ['born','idle','run','attack','taunt','hit','die'])assert.ok(gltf.animations.find(a=>a.name===name)?.channels.length>=100,name);
  assert.ok(gltf.meshes[0].primitives.every(p=>p.attributes.JOINTS_0!==undefined&&p.attributes.WEIGHTS_0!==undefined))
 }
});
test('each soldier receives independent cloned bones and safely releases them on reset',()=>{
 const ctx=vm.createContext({});ctx.window=ctx;for(const f of ['vendor/three/three.min.js','theme/scene-lighting.js','site/duel-stone.js'])vm.runInContext(read(f),ctx);
 const T=ctx.THREE,scene=new T.Scene(),view=new ctx.DuelStoneView(scene,{scale:.75});
 const asset=new T.Group(),bone=new T.Bone();bone.name='joint';asset.add(bone);
 const mesh=new T.SkinnedMesh(new T.BufferGeometry(),new T.MeshBasicMaterial());mesh.bind(new T.Skeleton([bone]));asset.add(mesh);
 const clip=new T.AnimationClip('idle',1,[new T.VectorKeyframeTrack('joint.position',[0,1],[0,0,0,1,0,0])]);view.assets=[{scene:asset,animations:[clip]}];
 const units=[1,2].map(i=>({id:'stone-'+i,x:i*10,z:0,angle:0,phase:'idle',phaseAt:0}));view.update(units,.2);
 const [a,b]=[...view.instances.values()];assert.notEqual(a.parts[0].object.getObjectByName('joint'),b.parts[0].object.getObjectByName('joint'));
 assert.equal(bone.position.x,0);view.clear();assert.equal(scene.children.length,0);assert.equal(view.instances.size,0);view.dispose()
});
