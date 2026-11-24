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
