import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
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
