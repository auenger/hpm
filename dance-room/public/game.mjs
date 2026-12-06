// Original music, difficulty rules and deterministic rhythm charts shared by both peers.
export const TRACKS = [
  {id:'moonrise', name:'月升序曲', style:'轻盈圆舞', bpm:108, beats:64, meter:3, root:60, color:'#e7b66c'},
  {id:'blue-hour', name:'蓝调时分', style:'夜色律动', bpm:120, beats:64, meter:4, root:57, color:'#86c5f0'},
  {id:'comet', name:'彗星来信', style:'星光电子', bpm:144, beats:80, meter:4, root:62, color:'#e69bdc'}
];
export const LEVELS = [
  {id:1,name:'初遇',keys:['F','J'],step:2,lookahead:2.5,windows:[.085,.145,.22]},
  {id:2,name:'邀舞',keys:['F','J'],step:1,lookahead:2.3,windows:[.075,.13,.19]},
  {id:3,name:'旋转',keys:['D','F','J','K'],step:1,lookahead:2,windows:[.065,.115,.17]},
  {id:4,name:'星跃',keys:['D','F','J','K'],step:.75,lookahead:1.8,windows:[.055,.10,.15]},
  {id:5,name:'共鸣',keys:['D','F','J','K'],step:.5,lookahead:1.55,windows:[.045,.09,.13]}
];
export function chartFor(trackId, difficulty) {
  const track=TRACKS.find(t=>t.id===trackId), level=LEVELS.find(l=>l.id===difficulty);
  if(!track||!level)throw Error('无效的曲目或难度');
  const beat=60/track.bpm, notes=[];
  let seed=track.bpm*193+difficulty*101;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let b=4;b<track.beats-1;b+=level.step) {
    if(difficulty===2 && b%4===3)continue;
    if(difficulty>=4 && random()<.06)continue;
    const key=level.keys[Math.floor(random()*level.keys.length)];
    notes.push({id:notes.length,time:b*beat,key});
    if(difficulty===5 && random()<.12){
      const other=level.keys[(level.keys.indexOf(key)+2)%4];
      notes.push({id:notes.length,time:b*beat,key:other});
    }
  }
  return {track,level,notes,duration:track.beats*beat};
}
export const POINTS={Perfect:1000,Great:700,Good:350,Miss:0};
export class Round {
  constructor(chart){this.chart=chart;this.results=new Map();this.score=0;this.combo=0;this.maxCombo=0;this.counts={Perfect:0,Great:0,Good:0,Miss:0};this.last=null;}
  record(note,grade,error=null){
    if(this.results.has(note.id))return null;
    const result={id:note.id,key:note.key,grade,error};
    this.results.set(note.id,result);this.score+=POINTS[grade];this.counts[grade]++;
    this.combo=grade==='Miss'?0:this.combo+1;this.maxCombo=Math.max(this.maxCombo,this.combo);this.last=result;
    return result;
  }
  advance(time){
    let changed=false;
    for(const note of this.chart.notes)if(note.time+this.chart.level.windows[2]<time&&!this.results.has(note.id)){this.record(note,'Miss');changed=true;}
    return changed;
  }
  hit(key,time){
    const [perfect,great,good]=this.chart.level.windows;
    const candidates=this.chart.notes.filter(n=>n.key===key&&!this.results.has(n.id)&&Math.abs(n.time-time)<=good);
    candidates.sort((a,b)=>Math.abs(a.time-time)-Math.abs(b.time-time));
    const note=candidates[0];if(!note)return null;
    const error=time-note.time, abs=Math.abs(error);
    return this.record(note,abs<=perfect?'Perfect':abs<=great?'Great':'Good',Math.round(error*1000));
  }
  summary(){
    return {score:this.score,combo:this.combo,maxCombo:this.maxCombo,counts:{...this.counts},accuracy:this.chart.notes.length?this.score/(1000*this.chart.notes.length):0,done:this.results.size,total:this.chart.notes.length,judged:[...this.results.keys()],last:this.last};
  }
}
