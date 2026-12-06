import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {loadBallroom} from '../dance-room/ballroom.mjs';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const context=vm.createContext({});
for(const path of ['vendor/three/three.min.js','site/ballroom-rhythm.js','site/ballroom-camera.js'])vm.runInContext(read(path),context);
const {BallroomRhythm:{Round,chartPoint},BallroomCamera,THREE}=context;
const chart=JSON.parse(read('site/ballroom/charts/waltz-1.json')),track=JSON.parse(read('site/ballroom/tracks/waltz-1.json'));
test('the one-star trial contains all 61 native taps inside the music duration',()=>{
 assert.equal(chart.notes.length,61);assert.equal(chart.notes[0].time,4.841);assert.equal(chart.notes.at(-1).time,84.054);
 const ids=new Set();for(const note of chart.notes){assert.equal(note.type,1);assert.ok(!ids.has(note.id));ids.add(note.id);assert.ok(note.time>0&&note.time<89.86);assert.ok(note.x>=0&&note.x<=chart.canvas[0]);assert.ok(note.y>=0&&note.y<=chart.canvas[1])}
 assert.ok(chart.notes.every((n,i)=>i===0||n.time>chart.notes[i-1].time))
});
test('all Perfect reproduces the native solo maximum, without double-counting taps',()=>{
 const round=new Round(chart);
 for(const note of chart.notes){assert.equal(round.hit(note.id,note.time).grade,'Perfect');assert.equal(round.hit(note.id,note.time),null)}
 assert.equal(round.score,20300);assert.equal(round.maxCombo,61);assert.equal(round.accuracy,1);
 assert.equal(round.finish().complete,true);assert.equal(round.advance(Infinity).length,0)
});
test('early taps wait; late taps miss; each boundary has one deterministic judgement',()=>{
 const note=chart.notes[0];
 for(const [error,grade] of [[-.301,null],[-.3,'Good'],[-.18,'Great'],[-.09,'Perfect'],[0,'Perfect'],[.09,'Perfect'],[.18,'Great'],[.3,'Good'],[.301,'Miss']]){
  const round=new Round(chart),result=round.hit(note.id,note.time+error);assert.equal(result?.grade??null,grade,String(error))
 }
 const round=new Round(chart);assert.equal(round.hit(note.id,note.time-1),null);assert.equal(round.hit(note.id,note.time).grade,'Perfect')
});
test('Miss breaks a combo and repeated frames cannot add misses or points',()=>{
 const round=new Round(chart);
 for(const note of chart.notes.slice(0,10))round.hit(note.id,note.time);
 assert.equal(round.combo,10);const points=round.score;
 round.advance(chart.notes[10].time+.31);assert.equal(round.combo,0);assert.equal(round.maxCombo,10);assert.equal(round.counts.Miss,1);
 for(let i=0;i<120;i++)round.advance(chart.notes[10].time+.31);
 assert.equal(round.score,points);assert.equal(round.counts.Miss,1);
 round.hit(chart.notes[11].id,chart.notes[11].time+.15);assert.equal(round.counts.Great,1);assert.equal(round.combo,1);assert.equal(round.score,points+100)
});
test('seeking resets the segment, marks practice and never carries an old combo',()=>{
 const round=new Round(chart);for(const n of chart.notes.slice(0,15))round.hit(n.id,n.time);
 round.seek(40);assert.equal(round.practice,true);assert.equal(round.score,0);assert.equal(round.combo,0);
 assert.equal(round.counts.Miss,chart.notes.filter(n=>n.time+.3<40).length);
 round.seek(0);assert.equal(round.results.size,0);assert.equal(round.practice,true);
 for(const n of chart.notes)round.hit(n.id,n.time);assert.equal(round.finish().practice,true)
});
test('a fully missed round has zero score and completes once',()=>{
 const round=new Round(chart);assert.equal(round.advance(89.86).length,61);const result=round.finish();assert.equal(result.score,0);assert.equal(result.accuracy,0);assert.equal(result.counts.Miss,61);assert.equal(result.complete,true)
});
test('native chart coordinates keep touch targets within desktop and portrait play areas',()=>{
 for(const [width,height] of [[1300,530],[390,366],[344,180]])for(const note of chart.notes){const p=chartPoint(note,chart,width,height);assert.ok(p.x>=36&&p.x<=width-36);assert.ok(p.y>=36&&p.y<=height-36)}
});
function rhythmHarness(){
 const elements=new Map(),listeners=new Map(),keys=new Map();
 const element=()=>({clientWidth:800,clientHeight:500,hidden:false,textContent:'',children:[],dataset:{},style:{setProperty(){}},classList:{toggle(){},add(){}},querySelector(selector){return this.children.find(child=>child.className===selector.slice(1))},setAttribute(){},replaceChildren(){this.children=[]},append(...children){this.children.push(...children)},remove(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
 const audio={currentTime:0,paused:true,seeking:false,readyState:4,playbackRate:1,addEventListener(name,callback){listeners.set(name,callback)}};
 const uiContext=vm.createContext({BallroomRhythm:context.BallroomRhythm,document:{getElementById:get,createElement:element,body:element()},window:{addEventListener(name,fn){keys.set(name,fn)}},ResizeObserver:class{observe(){}},ballroomStored:(_key,fallback)=>fallback,ballroomSave(){},setTimeout(){},performance:{now:()=>0}});
 vm.runInContext(read('site/ballroom-rhythm-ui.js'),uiContext);
 const ui=uiContext.createRhythmUI({audio,isReady:()=>true,onStart(){}});
 return {ui,audio,get,listeners,keys}
}
test('switching from a charted song to an ordinary dance clears the rhythm round and accepts subsequent songs',()=>{
 const {ui,audio,get,listeners,keys}=rhythmHarness();
 ui.load(chart);ui.setActive(true);audio.paused=false;listeners.get('play')();
 audio.currentTime=chart.notes[0].time;ui.tick();keys.get('keydown')({code:'KeyF',target:{tagName:'BODY'},preventDefault(){},stopPropagation(){}});
 assert.equal(ui.round.results.size,1);assert.equal(ui.round.counts.Perfect,1);
 audio.paused=true;listeners.get('pause')();ui.setActive(false);
 // selectSong loads null for each of the 38 dances without a rhythm chart.
 assert.doesNotThrow(()=>ui.load(null));assert.equal(ui.round,null);
 assert.equal(get('rhythmProgress').textContent,'0 / 0');assert.equal(get('rhythmScore').textContent,'0');assert.equal(get('rhythmField').children.length,0);
 ui.setActive(true);audio.paused=false;listeners.get('play')();ui.tick();ui.seek();keys.get('keydown')({code:'KeyJ',target:{tagName:'BODY'},preventDefault(){},stopPropagation(){}});listeners.get('ended')();ui.reset();
 assert.equal(ui.round,null);assert.equal(get('rhythmIntro').hidden,true);
 ui.load(chart);assert.ok(ui.round);assert.equal(get('rhythmProgress').textContent,'0 / 61');assert.equal(get('rhythmIntro').hidden,false);
 audio.currentTime=0;listeners.get('play')();audio.currentTime=chart.notes[0].time;ui.tick();keys.get('keydown')({code:'KeyJ',target:{tagName:'BODY'},preventDefault(){},stopPropagation(){}});assert.equal(ui.round.counts.Perfect,1);
});
test('native camera samples interpolate normalized rotations and clamp at track ends',()=>{
 assert.equal(track.frames.length,2636);const origin=[15,12.5,-20];
 for(const time of [-5,0,.017,5,15.4,40,65,80,89.86,999]){
  const pose=BallroomCamera.sample(track,time,origin);assert.ok(pose.position.toArray().every(Number.isFinite));assert.ok(Math.abs(pose.quaternion.length()-1)<1e-6);assert.ok(Math.abs(pose.fov-35)<1e-8)
 }
 assert.ok(BallroomCamera.sample(track,-1,origin).position.distanceTo(BallroomCamera.sample(track,0,origin).position)<1e-8);
 assert.ok(BallroomCamera.sample(track,200,origin).position.distanceTo(BallroomCamera.sample(track,track.duration,origin).position)<1e-8);
 const shifted=BallroomCamera.sample(track,12,[0,0,0]).position.add(new THREE.Vector3(...origin));assert.ok(shifted.distanceTo(BallroomCamera.sample(track,12,origin).position)<1e-8)
});
test('camera pause and seek are deterministic, and portrait preserves horizontal coverage',()=>{
 const a=BallroomCamera.sample(track,40,[0,0,0]);BallroomCamera.sample(track,60,[0,0,0]);const b=BallroomCamera.sample(track,40,[0,0,0]);
 assert.ok(a.position.distanceTo(b.position)<1e-9);assert.ok(a.quaternion.angleTo(b.quaternion)<1e-7);
 const portrait=BallroomCamera.sample(track,40,[0,0,0],390/844);assert.ok(portrait.fov>35&&portrait.fov<=100)
});

test('every selectable song decodes its own camera, including the original waltz reference',async()=>{
 const {file}=await loadBallroom();
 const songs=JSON.parse(read('site/ballroom/catalog.json')).songs;
 for(const song of songs){
  const bytes=readFileSync(await file('/originals/'+song.source.camera[0]));
  const decoded=BallroomCamera.decodeNative(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),song);
  assert.ok(decoded.fov>0&&decoded.fov<90,song.title);
  assert.ok(decoded.frames.every((f,i)=>f.every(Number.isFinite)&&(!i||f[0]>=decoded.frames[i-1][0])),song.title);
  if(song.id==='101'){
   assert.equal(decoded.frames.length,track.frames.length);
   for(let i=0;i<track.frames.length;i+=13){
    const expected=track.frames[i],actual=decoded.frames[i];
    assert.ok(actual.slice(0,4).every((v,j)=>Math.abs(v-expected[j])<.00001));
    assert.ok(Math.abs(new THREE.Quaternion(...actual.slice(4)).dot(new THREE.Quaternion(...expected.slice(4))))>.99999);
   }
  }
 }
});

test('random group keeps one valid layout across a held pair',()=>{
 const chart={canvas:[1334,750],notes:[
  {id:'start',x:10,y:10,layoutGroup:4,positions:[[20,20],[30,30],[0,0]]},
  {id:'end',x:10,y:10,layoutGroup:4,positions:[[20,20],[30,30],[45,45]]}
 ]};
 const selected=context.BallroomRhythm.chooseLayout(chart,()=>.99);
 assert.ok(selected.notes.every(note=>note.x===30&&note.y===30));
 assert.equal(chart.notes[0].x,10);
});

test('offset contacts resolve independently by position and musical time',()=>{
 const {Round,pickNote,chartPoint}=context.BallroomRhythm;
 const a={...chart.notes[0],id:'left',time:2,x:400},b={...a,id:'right',x:930};
 const earlier={...a,id:'expired',time:1.5},upcoming={...a,id:'approaching',time:3,x:555};
 const tail={...a,id:'tail',previous:'head',x:555};
 const round=new Round({...chart,notes:[earlier,a,b,tail,upcoming]});
 const left=chartPoint(a,chart,390,360),right=chartPoint(b,chart,390,360);
 const pick=(x,t)=>pickNote(round,t,x,left.y,390,360,52);
 assert.equal(pick(left.x+37,2).id,a.id);
 round.hit(a.id,2);
 assert.equal(pick(right.x-37,2.075).id,b.id);
 round.hit(b.id,2.075);
 assert.equal(round.results.size,2);
 assert.equal(pick(left.x,2),upcoming); // Early feedback only; no extra score.
 assert.equal(pick(0,2),null);
});

test('standalone early taps immediately consume each visible note once',()=>{
 const standalone={...chart,earlyPerfect:.5,earlyGreat:1.1},note=chart.notes[0];
 for(const [error,grade] of [[-1.61,null],[-1.6,'Miss'],[-1.101,'Miss'],[-1.1,'Great'],[-.75,'Great'],[-.501,'Great'],[-.5,'Perfect'],[-.499,'Perfect'],[0,'Perfect'],[.091,'Great'],[.25,'Good']]){
  const round=new Round(standalone),result=round.hit(note.id,note.time+error);
  assert.equal(result?.grade??null,grade,String(error));
  if(result)assert.equal(round.hit(note.id,note.time),null);
 }
 const [left,right]=chart.notes.slice(0,2).map(note=>({...note,time:2}));
 const round=new Round({...standalone,notes:[left,right]});
 assert.equal(round.hit(left.id,1.5).grade,'Perfect');
 assert.equal(round.hit(right.id,1.499).grade,'Great');
 assert.equal(round.combo,2);
});


test('held slide tracks score ordered crossings on a fast or delayed swipe and stop on release',()=>{
 const {ui,audio,get,listeners,keys}=rhythmHarness(),field=get('rhythmField');
 field.getBoundingClientRect=()=>({left:0,top:0});field.setPointerCapture=()=>{};
 const notes=[
  {id:'a',time:4,x:100,y:350,type:3,next:'b'},
  {id:'b',time:5,x:600,y:350,type:3,previous:'a',next:'c'},
  {id:'c',time:6,x:1100,y:350,type:3,previous:'b'}
 ];
 const slide={...chart,notes,earlyPerfect:.5,earlyGreat:1.1};
 function start(){
  audio.currentTime=0;audio.paused=true;ui.load(slide);ui.setActive(true);
  audio.paused=false;listeners.get('play')();audio.currentTime=4;pointer('pointerdown',notes[0]);
 }
 function pointer(type,n){
  const p=chartPoint(n,slide,field.clientWidth,field.clientHeight);
  keys.get(type)({pointerId:7,pointerType:'touch',button:0,clientX:p.x,clientY:p.y,target:{closest:()=>field},preventDefault(){},stopPropagation(){}})
 }
 for(const time of [4.1,8]){
  start();audio.currentTime=time;ui.tick();assert.equal(ui.round.results.size,1);
  pointer('pointermove',notes[2]);pointer('pointerup',notes[2]);
  assert.deepEqual(Array.from(ui.round.results.keys()),['a','b','c']);
  assert.equal(ui.round.combo,3);assert.ok(ui.round.score>0);
  assert.equal(ui.round.results.get('c').grade,'Great')
 }
 start();pointer('pointerup',notes[0]);audio.currentTime=8;ui.tick();
 assert.equal(ui.round.counts.Miss,2);
});
