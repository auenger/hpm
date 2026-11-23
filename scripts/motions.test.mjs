import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=name=>readFileSync(new URL('../theme/'+name,import.meta.url),'utf8');
function resources(fetch=()=>{}){
 const c=vm.createContext({window:{playerMotionCatalog:{bundles:{a:'first.json',b:'first.json'}}},fetch,atob});vm.runInContext(code('motion-resources.js'),c);return c
}
test('quantized tracks decode negative deltas, wrapping coordinates and unit quaternions',()=>{
 const c=resources();
 const raw=Buffer.from(new Uint16Array([0,65535,0,65535,1,65535,1,32768,1]).buffer).toString('base64');
 const values=c.decodeMotionValues('position',raw,{min:[-5,-10,0],step:[10/65535,20/65535,2/65535]});
 assert.ok(Math.abs(values[0]+5)<1e-5);assert.ok(Math.abs(values[1]-10)<1e-5);assert.ok(Math.abs(values[3]-5)<1e-5);assert.ok(Math.abs(values[4]+10)<1e-5);assert.ok(Math.abs(values[6]+5)<1e-5);
 const q=Buffer.from(new Uint16Array([30000,10000,20000,40000]).buffer).toString('base64');
 const rotation=c.decodeMotionValues('quaternion',q,{min:[0,0,0,0],step:[1/65535,1/65535,1/65535,1/65535]});
 assert.ok(Math.abs(Math.hypot(...rotation)-1)<1e-6);
});
test('concurrent clips share a download and a failed download can be retried',async()=>{
 let calls=0;const c=resources(async()=>{calls++;if(calls===1)throw Error('offline');return {ok:true,json:async()=>({a:[1],b:[2]})}});
 await assert.rejects(c.loadMotionResource('a'),/offline/);
 const [a,b]=await Promise.all([c.loadMotionResource('a'),c.loadMotionResource('b')]);assert.equal(calls,2);assert.equal(a[0],1);assert.equal(b[0],2);
});
function actionContext(){
 const elements=new Map();const element=()=>({children:[],dataset:{},textContent:'',append(v){this.children.push(v)},querySelectorAll:()=>[],setAttribute(){},addEventListener(){}});
 const callbacks=new Set(),model={},wand={visible:true},pending={};
 const action=()=>({reset(){return this},setLoop(){return this},fadeIn(){return this},fadeOut(){return this},play(){return this},stop(){return this}});
 const c=vm.createContext({window:{},id:key=>{if(!elements.has(key))elements.set(key,element());return elements.get(key)},document:{createElement:element,addEventListener(){}},model,avatarSex:'female',motion:'idle',actions:{idle:action(),slow:action(),fast:action()},installed:new Map([[101,wand]]),baseParts:[],pressed:new Set(),route:[],walkingGoal:null,playing:true,THREE:{LoopRepeat:2201,LoopOnce:2200},mixer:{addEventListener:(event,fn)=>callbacks.add(fn),removeEventListener:(event,fn)=>callbacks.delete(fn)},prepareWandAction:name=>name==='slow'?new Promise(resolve=>pending.slow=resolve):Promise.resolve(),playMovement:name=>{c.motion=name}});
 vm.runInContext(code('motions.js'),c);return {c,wand,pending,callbacks}
}
test('a late animation download cannot replace the more recent selection',async()=>{
 const {c,pending}=actionContext();const slow=c.playAvatarAction('slow');await c.playAvatarAction('fast',{loop:true});pending.slow();assert.equal(await slow,null);assert.equal(c.motion,'fast');
});
test('switching actions clears finish listeners and restores a hidden wand',async()=>{
 const {c,wand,callbacks}=actionContext();
 await c.playAvatarAction('fast',{wand:false});assert.equal(wand.visible,false);assert.equal(callbacks.size,1);
 await c.playAvatarAction('fast',{wand:true});assert.equal(wand.visible,true);assert.equal(callbacks.size,1);
 c.cancelManualMotion();assert.equal(callbacks.size,0);assert.equal(wand.visible,true);
});
test('all six Phantom outfit variants have distinct native material mappings',()=>{
 const ids=['10453660','1045366001','1045366002','10453661','1045366101','1045366102'];const c=vm.createContext({window:{wearItems:ids.map(id=>({id,t:[]}))}});
 vm.runInContext(code('outfit-materials.js'),c);
 for(const item of c.window.wearItems)assert.equal(item.alphaTest,.5);const textures=c.window.wearItems.map(item=>item.t[0]);assert.equal(new Set(textures).size,6);for(const key of textures)assert.ok(c.window.materialResources[key]);
});
test('every exposed action has a matching clip for each listed player rig',()=>{
 const c=vm.createContext({window:{}});vm.runInContext(code('action-catalog.js'),c);const data=c.window.playerMotionCatalog;
 for(const item of data.items){assert.ok(item.icon);assert.ok(item.sex.length);for(const sex of item.sex){const key=data.keys[sex][item.anim];assert.ok(key,item.anim+' '+sex);assert.ok(data.bundles[key],key)}}
});
