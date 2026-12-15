import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const c=vm.createContext({console});c.window=c;
for(const p of ['vendor/three/three.min.js','local/tour-magic.js'])vm.runInContext(read(p),c);
const {THREE:T,TourMagic,TourMagicMath:M}=c;
const cards=JSON.parse(read('site/duel/catalog.json')).cards,point=(x,z)=>new T.Vector3(x,0,z);
test('aim clips distance and respects map obstacles',()=>{
 assert.equal(M.limitTarget(point(0,0),point(100,0),48,()=>true).x,48);
 const at=M.limitTarget(point(0,0),point(30,0),58,p=>p.x<11||p.x>15);assert.ok(at.x<11&&at.x>9);
 assert.equal(M.limitTarget(point(0,0),point(0,0),48,()=>true).length(),0)
});
test('summons occupy separate valid locations, never the player or blocked points',()=>{
 const points=M.summonPoints(point(0,0),point(0,24),p=>p.x>=0||p.z<22);
 assert.ok(points.length>=1&&points.length<=2);for(const p of points){assert.ok(p.distanceTo(point(0,0))>=7);assert.ok(p.x>=0||p.z<22)}
 if(points.length===2)assert.ok(points[0].distanceTo(points[1])>=10);
 assert.equal(M.summonPoints(point(0,0),point(0,24),()=>false).length,0)
});
function fixture(){
 const scene=new T.Scene(),root=new T.Group(),wand=new T.Group();root.add(wand);scene.add(root);
 const actor={root,wand},position=point(0,0),events=[],casts=[];
 const magic=new TourMagic({scene,actor:()=>actor,position:()=>position,ground:()=>0,valid:()=>true,announce:s=>events.push(s),beginCast:card=>casts.push(card.id),onChange:()=>{}});
 magic.cards=cards;magic.ready=true;const effects=[];
 magic.fx={effects,spawn(name,p,opts={}){const effect={name,root:new T.Group(),...opts};effect.root.position.copy(p);effects.push(effect);return effect},stop(){},clear(){effects.length=0},update(){}};
 magic.stoneView={clear(){},update(){}};
 return {magic,scene,actor,position,events,casts,effects}
}
test('walking and casting modes equip wand and prevent repeated cast during clip',()=>{
 const {magic,actor,casts}=fixture();magic.syncActor();assert.equal(actor.wand.visible,false);
 magic.equip(true);assert.equal(actor.wand.visible,true);assert.equal(magic.selected,cards[0].id);
 assert.equal(magic.cast(point(0,24)),true);assert.equal(magic.cast(point(0,24)),false);assert.equal(casts.length,1);
 magic.tick(.2);assert.equal(magic.totalCasts,0);magic.tick(.21);assert.equal(magic.totalCasts,1);assert.equal(magic.projectiles.length,1);
 magic.tick(1.5);assert.equal(magic.casting,null);assert.equal(magic.projectiles.length,0);
 magic.moveMode();assert.equal(magic.selected,null);assert.equal(actor.wand.visible,true);assert.equal(magic.cast(),false);magic.equip(false);assert.equal(actor.wand.visible,false)
});
test('shield follows actor and guardian effects clear on scene changes',()=>{
 const {magic,position,effects}=fixture();magic.equip(true);magic.select('1081');assert.equal(magic.cast(),true);magic.tick(.41);assert.ok(magic.shield);
 position.x=12;magic.tick(.2);assert.equal(magic.shield.mesh.position.x,12);magic.tick(2);assert.equal(magic.casting,null);
 magic.select('1002');assert.equal(magic.cast(point(12,25)),true);magic.tick(.41);assert.equal(magic.units.length,2);
 magic.tick(4);assert.ok(magic.units.every(u=>u.phase==='idle'));magic.clear();assert.equal(magic.units.length,0);assert.equal(magic.shield,null);assert.equal(magic.casting,null);assert.equal(effects.length,0);
});
