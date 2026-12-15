// A deterministic, audio-clock-driven practice round. No timers award points.
(function(scope){
 'use strict';
 function gradeAt(chart,error){
  const epsilon=1e-7;
  if(error < -chart.leadIn-epsilon)return null;
  const distance=Math.abs(error);
  const perfectWindow=error<0?(chart.earlyPerfect??chart.windows.Perfect):chart.windows.Perfect;
  if(distance<=perfectWindow+epsilon)return 'Perfect';
  if(error<0 && chart.earlyGreat!==undefined)return distance<=chart.earlyGreat+epsilon?'Great':'Miss';
  if(distance<=chart.windows.Great+epsilon)return 'Great';
  if(distance<=chart.windows.Good+epsilon)return 'Good';
  return error>0?'Miss':null
 }
 class Round {
  constructor(chart){this.chart=chart;this.reset()}
  reset(){this.results=new Map();this.score=0;this.combo=0;this.maxCombo=0;this.counts={Perfect:0,Great:0,Good:0,Miss:0};this.practice=false;this.finished=false}
  record(note,grade,error=null){
   if(this.finished||this.results.has(note.id))return null;
   const rule=this.chart.rules.find(rule=>rule.name===grade);
   this.combo=grade==='Miss'?0:this.combo+1;this.maxCombo=Math.max(this.maxCombo,this.combo);
   const points=rule.score+Math.floor(this.combo/this.chart.comboStep)*rule.comboScore*this.chart.comboMultiplier;
   const result={id:note.id,grade,error,points};this.results.set(note.id,result);this.score+=points;this.counts[grade]++;return result
  }
  hit(id,time){
   const note=this.chart.notes.find(note=>note.id===id);if(!note||this.results.has(id)||this.finished)return null;
   const error=time-note.time,grade=gradeAt(this.chart,error);
   return grade?this.record(note,grade,error):null
  }
  crossSlide(note,time){
   const error=time-note.time;
   const perfectWindow=this.chart.earlyPerfect??this.chart.windows.Perfect;
   return this.record(note,Math.abs(error)<=perfectWindow+1e-7?'Perfect':'Great',error)
  }
  advance(time,protectedNotes){
   if(this.finished)return [];
   return this.chart.notes.filter(note=>!this.results.has(note.id)&&!protectedNotes?.has(note.id)&&time>note.time+this.chart.windows.Good+1e-7).map(note=>this.record(note,'Miss'))
  }
  seek(time){
   // A seek starts a fresh practice segment; skipped notes cannot produce a saved record.
   this.reset();this.practice=true;
   for(const note of this.chart.notes)if(note.time+this.chart.windows.Good<time)this.record(note,'Miss')
  }
  get accuracy(){return this.results.size?(this.counts.Perfect+this.counts.Great*.5+this.counts.Good*.25)/this.results.size:0}
  finish(){this.finished=true;return this.summary()}
  summary(){return {score:this.score,combo:this.combo,maxCombo:this.maxCombo,counts:{...this.counts},accuracy:this.accuracy,total:this.results.size,practice:this.practice,complete:this.results.size===this.chart.notes.length}}
 }
 function chartPoint(note,chart,width,height){
  const inset=36;return {x:inset+note.x/chart.canvas[0]*Math.max(0,width-inset*2),y:inset+(1-note.y/chart.canvas[1])*Math.max(0,height-inset*2)}
 }
 // Every note in a random group uses the same source layout, including both
 // ends of a hold. Some groups supply fewer than three alternate layouts.
 function chooseLayout(chart,random=Math.random){
  if(!chart?.notes.some(note=>note.positions))return chart;
  const groups=new Map();
  for(const note of chart.notes){
   if(!note.positions)continue;
   const options=groups.get(note.layoutGroup)||[-1,0,1,2];
   groups.set(note.layoutGroup,options.filter(i=>i<0||note.positions[i]?.every((v,k)=>v>0&&v<=chart.canvas[k])))
  }
  const choices=new Map([...groups].map(([key,options])=>[key,options[Math.floor(random()*options.length)]]));
  return {...chart,notes:chart.notes.map(note=>{
   const point=note.positions?.[choices.get(note.layoutGroup)];
   return point?{...note,x:point[0],y:point[1]}:note
  })}
 }
 function pickNote(round,time,x,y,width,height,radius){
  const chart=round.chart;
  let best=null,bestDistance=Infinity,bestError=Infinity,playable=false;
  for(const note of chart.notes){
   const delta=note.time-time;
   if(delta>chart.leadIn)break;
   if(delta < -chart.windows.Good-1e-7 || note.previous || round.results.has(note.id))continue;
   const inWindow=delta<=(chart.earlyGreat??chart.windows.Good)+1e-7;
   if(playable&&!inWindow)continue;
   const point=chartPoint(note,chart,width,height),distance=Math.hypot(point.x-x,point.y-y);
   if(distance>radius)continue;
   const error=Math.abs(delta);
   if((inWindow&&!playable)||distance<bestDistance||(distance===bestDistance&&error<bestError)){
    best=note;bestDistance=distance;bestError=error;playable=inWindow
   }
  }
  return best
 }
 scope.BallroomRhythm={Round,chartPoint,chooseLayout,pickNote}
})(globalThis);
