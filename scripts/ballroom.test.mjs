import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import vm from 'node:vm';
const repo=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,repo),'utf8');
const context=vm.createContext({});context.window=context;
for(const file of ['vendor/three/three.min.js','site/ballroom-timing.js','theme/action-catalog.js'])vm.runInContext(read(file),context);
const {THREE:T,BallroomTiming:timing}=context;
const catalog=JSON.parse(read('site/ballroom/catalog.json'));
test('pause, buffering and backward seek keep the pair on the audio clock',()=>{
 const makeActor=duration=>{
  const root=new T.Object3D();root.name='bip001';
  const clip=new T.AnimationClip('dance',duration,[new T.VectorKeyframeTrack('.position',[0,duration],[0,0,0,duration,0,0])]);
  const mixer=new T.AnimationMixer(root);mixer.clipAction(clip).play();return {root,clip,mixer}
 };
 const actors=[makeActor(90),makeActor(90)];
 for(const time of [0,12,12,12,45,89.999,8,0,36]){
  timing.applyPairTime(actors,time,.35);
  for(const actor of actors)assert.ok(Math.abs(actor.root.position.x-timing.motionTime(time,.35,90))<1e-7)
 }
});
test('native start offsets and shorter clips hold their final pose without wrapping',()=>{
 assert.equal(timing.motionTime(.2,-.5,90),0);
 assert.equal(timing.motionTime(20,.4,90),20.4);
 assert.equal(timing.motionTime(91,0,88.5),88.5-1e-4);
});
test('guest choreography follows the recorded phrases and blends both loop seams on seek',()=>{
 const {arrangement,duration}=JSON.parse(read('local/ballroom-songs.json'))[0];
 const {phraseStarts,phraseSeconds,loopEnd,loopStart}=arrangement;
 const at=t=>timing.arrangedTime(t,arrangement);
 assert.equal(at(0).time,0);
 assert.equal(at(phraseStarts[1]).time,phraseSeconds);
 for(const elapsed of [loopEnd,loopEnd+(loopEnd-loopStart)]){
  const i=Math.floor(elapsed/phraseSeconds);
  const t=phraseStarts[i]+(phraseStarts[i+1]-phraseStarts[i])*(elapsed/phraseSeconds-i);
  const frame=at(t+1e-6);
  assert.ok(Math.abs(frame.time-loopStart)<1e-4&&Math.abs(frame.previous-loopEnd)<1e-4);
  assert.ok(frame.blend>.999&&at(t+.7).blend===0);
 }
 assert.ok(at(duration-.1).time>at(duration-1).time);
});
test('every song has both native roles for both player rigs and a single audio track',()=>{
 assert.equal(catalog.songs.length,39);const events=new Set();
 for(const song of catalog.songs){
  assert.ok(!events.has(song.event));events.add(song.event);
  assert.equal(song.offset,(song.source.musicDelay-song.source.actionDelay)/1000);
  for(const sex of ['male','female'])for(const role of ['lead','follow']){
   const key=context.playerMotionCatalog.keys[sex][song[role]];
   assert.ok(key,sex+' '+song.title+' '+role);assert.ok(context.playerMotionCatalog.bundles[key])
  }
  assert.ok(song.audio.startsWith('memory/audio/')&&song.audio.endsWith('.mp3'));
  assert.ok(song.duration>0)
 }
});
test('both native halls embed their textures and fit the Pages file limit',()=>{
 for(const scene of catalog.scenes){
  const path=new URL('site/'+scene.url,repo),data=readFileSync(path);
  assert.ok(statSync(path).size<25*1024*1024);assert.equal(data.readUInt32LE(0),0x46546c67);
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
  assert.ok(gltf.nodes.length>200);assert.ok(gltf.images.length>20);
  assert.ok(gltf.images.every(image=>image.bufferView!==undefined&&!image.uri));
  assert.ok(!gltf.nodes.some(node=>/xunlu|pengzhuang|_kqq|_col\b/i.test(node.name)));
 }
});

test('gala rounds use every matched look once and keep seeks stable',()=>{
 const scope=vm.createContext({window:{}});
 vm.runInContext(read('site/ballroom-gala.js'),scope);
 vm.runInContext(read('wear-catalog.js'),scope);
 const styles=vm.runInContext('ballroomGalaStyles',scope);
 const items=new Map(scope.window.wearItems.map(item=>[item.id,item]));
 const size=styles.length;
 assert.equal(new Set(styles.map(style=>style.name)).size,size);
 for(const style of styles)for(const [i,sex] of ['male','female'].entries()){
  const [dress,hair]=style[sex].map(id=>items.get(id));
  assert.equal(dress.n,style.name);assert.equal(dress.s,3);assert.equal(hair.s,1);
  assert.equal(dress.sex,i+1);assert.equal(hair.sex,i+1);assert.ok(dress.m&&hair.m)
 }
 let previous=0;
 for(let session=0;session<5;session++){
  const at=scope.createGalaOrder(size,previous);
  let last=-1,opening=previous;
  for(let round=0;round<4;round++){
   const start=round*size,looks=Array.from({length:size},(_,i)=>at(start+i));
   assert.equal(new Set(looks).size,size);assert.notEqual(looks[0],last);assert.notEqual(looks[0],opening);
   assert.equal(at(start+2),looks[2]);last=looks.at(-1);opening=looks[0]
  }
  previous=at(0)
 }
});

test('a seek during preload only swaps fully prepared pairs at the latest destination',async()=>{
 const scope=vm.createContext({});vm.runInContext(read('site/ballroom-gala.js'),scope);
 let finishLoad;
 const gate=new Promise(resolve=>{finishLoad=resolve});
 const actors=[false,true].map(slow=>{
  const loaded=new Set([0]);
  return {shown:0,loaded,hasLook:i=>loaded.has(i),
   async prepareLook(i){if(slow&&i===1)await gate;loaded.add(i)},
   setLook(i){assert.ok(loaded.has(i));this.shown=i},
   retainLooks(current,next){for(const i of loaded)if(i!==this.shown&&i!==current&&i!==next)loaded.delete(i)}
  }
 });
 const wardrobe=scope.createGalaWardrobe(actors,assert.fail);
 const pending=wardrobe.show(1,2);await Promise.resolve();
 assert.deepEqual(actors.map(a=>a.shown),[0,0]);
 wardrobe.show(5,6);finishLoad();await pending;
 assert.deepEqual(actors.map(a=>a.shown),[5,5]);
 for(const actor of actors)assert.deepEqual([...actor.loaded].sort(),[5,6]);
 await wardrobe.show(6,7);assert.deepEqual(actors.map(a=>a.shown),[6,6]);
 wardrobe.close()
});
