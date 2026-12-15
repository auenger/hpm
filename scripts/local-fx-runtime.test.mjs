import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import THREE from '../vendor/three/three.min.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('wand glow observes delay, opacity and finite burst lifetime',()=>{
 const c={THREE};
 runInNewContext(read('theme/wand-fx.js'),c);
 const s=new THREE.Sprite();
 s.userData.wandGlow={delay:.25,time:0,life:1,alpha:.3,loop:false};
 c.stepWandGlow(s,.1);assert.equal(s.visible,false);
 c.stepWandGlow(s,.65);assert.equal(s.material.opacity,.3);
 c.stepWandGlow(s,.5);assert.equal(s.visible,false);
 s.userData.wandGlow.loop=true;
 c.stepWandGlow(s,.5);assert.equal(s.visible,true);assert.equal(s.material.opacity,.3);
});
test('outfit particles respect emission plane, expire on stop, and reset on replay',async()=>{
 const c={window:{},THREE:{...THREE,TextureLoader:class{async loadAsync(){return new THREE.Texture()}}}};
 runInNewContext(read('local/outfit-fx-catalog.js'),c);
 const catalog=c.window.outfitFxCatalog;
 const layer=Object.values(catalog.effects).flatMap(e=>e.layers).find(l=>l.kind==='ParticleSystem');
 catalog.items.example={move:'particles'};
 catalog.effects.particles={layers:[{...layer,plane:[1,0,0],radius:[[0,2]],emissionHeight:0,rate:5,minLife:.3,maxLife:.3,delay:0}]};
 runInNewContext(read('local/outfit-fx.js'),c);
 const fx=c.window.OutfitFX,root=await fx.create('example');
 const [state]=root.userData.outfitFx.moving;
 fx.step(root,.05,true);
 assert.ok(state.node.visible);
 assert.ok(state.particles.some(p=>p.sprite.visible));
 for(const p of state.particles)assert.ok(Math.abs(p.start.x)<1e-6);
 for(let i=0;i<5;i++)fx.step(root,.1,false);
 assert.equal(state.node.visible,false);
 fx.step(root,.05,true);fx.restart(root);
 assert.equal(state.accumulator,0);assert.equal(state.node.visible,false);
 assert.ok(state.particles.every(p=>!p.sprite.visible));
});

test('wand particle layers have local textures and finite transforms throughout playback',async()=>{
 const c={window:{},THREE:{...THREE,TextureLoader:class{async loadAsync(){return new THREE.Texture()}}}};
 runInNewContext(read('local/outfit-fx-catalog.js'),c);
 runInNewContext(read('local/outfit-fx.js'),c);
 const fx=c.window.OutfitFX;
 const paths=new Set();
 for(const [path,effect] of Object.entries(c.window.outfitFxCatalog.wandEffects)){
  if(!effect.layers.length)continue;
  for(const layer of effect.layers)paths.add(layer.texture.url);
  const root=await fx.wand(path,true);
  assert.equal(root.children.length,effect.layers.length,path);
  for(let i=0;i<25;i++){
   fx.step(root,.08);
   root.traverseVisible(o=>{
    if(!o.material)return;
    assert.ok([...o.position.toArray(),...o.scale.toArray(),o.material.opacity].every(Number.isFinite),path);
    assert.ok(o.material.map,path);
   });
  }
 }
 assert.ok(paths.size);
 for(const path of paths)assert.ok(readFileSync(new URL('../'+path,import.meta.url)).length,path);
});

test('a moving outfit leaves particles at the point of emission',async()=>{
 const c={window:{},THREE:{...THREE,TextureLoader:class{async loadAsync(){return new THREE.Texture()}}}};
 runInNewContext(read('local/outfit-fx-catalog.js'),c);
 const catalog=c.window.outfitFxCatalog;
 const layer=Object.values(catalog.effects).flatMap(e=>e.layers).find(l=>l.kind==='ParticleSystem');
 catalog.items.test={move:'trail'};
 catalog.effects.trail={layers:[{...layer,velocityMin:[],velocityMax:[],gravity:[],rate:1,minLife:1,maxLife:1,delay:0}]};
 runInNewContext(read('local/outfit-fx.js'),c);
 const fx=c.window.OutfitFX,root=await fx.create('test');
 fx.step(root,.05,true);
 const p=root.userData.outfitFx.moving[0].particles[0].sprite;
 const start=p.getWorldPosition(new THREE.Vector3());
 root.position.x+=10;root.rotation.y=.5;fx.step(root,.05,false);
 assert.ok(p.getWorldPosition(new THREE.Vector3()).distanceTo(start)<1e-6);
});
