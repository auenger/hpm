// A deterministic, audio-clock-driven practice round. No timers award points.
(function(scope){
 'use strict';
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
   const error=time-note.time,absolute=Math.abs(error),grade=Object.keys(this.chart.windows).find(grade=>absolute<=this.chart.windows[grade]+1e-7);
   // Taps before the approach ring reaches the judgement window do not consume a note.
   return grade?this.record(note,grade,error):error>this.chart.windows.Good?this.record(note,'Miss',error):null
  }
  advance(time){
   if(this.finished)return [];
   return this.chart.notes.filter(note=>!this.results.has(note.id)&&time>note.time+this.chart.windows.Good+1e-7).map(note=>this.record(note,'Miss'))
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
 scope.BallroomRhythm={Round,chartPoint}
})(globalThis);
