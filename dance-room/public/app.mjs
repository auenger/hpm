import {TRACKS,LEVELS,chartFor,Round} from './game.mjs';
import * as audio from './audio.mjs';
const $=id=>document.getElementById(id);
let track=TRACKS[0],level=LEVELS[0],chart=chartFor(track.id,level.id),round=null,startAt=0,running=false,starting=false,raf,lastJudgment=0,offset=0;
const nodes=new Map();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const format=t=>Math.floor(Math.max(0,t)/60).toString().padStart(2,'0')+':'+Math.floor(Math.max(0,t)%60).toString().padStart(2,'0');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function selection(){
 chart=chartFor(track.id,level.id);
 $('tracks').innerHTML=TRACKS.map(t=>'<button class="track '+(t===track?'selected':'')+'" data-track="'+t.id+'" aria-pressed="'+(t===track)+'" '+(running?'disabled':'')+'><span class="disc" style="--disc:'+t.color+'"></span><span><strong>'+esc(t.name)+'</strong><small>'+esc(t.style)+'</small></span><span class="bpm">'+t.bpm+' BPM</span></button>').join('');
 $('levels').innerHTML=LEVELS.map(l=>'<button class="level '+(l===level?'selected':'')+'" data-level="'+l.id+'" aria-label="'+l.id+' 星 '+l.name+'" aria-pressed="'+(l===level)+'" '+(running?'disabled':'')+'>'+l.id+'★</button>').join('');
 $('levelDesc').textContent=level.name+' · '+chart.notes.length+' 个节拍 · '+level.keys.length+' 键 · 判定窗 ±'+Math.round(level.windows[2]*1000)+'ms';
 $('keys').innerHTML=level.keys.map(k=>'<kbd>'+k+'</kbd>').join('');
 $('pad').innerHTML=level.keys.map(k=>'<button data-key="'+k+'" aria-label="击拍 '+k+'">'+k+'</button>').join('');
 $('songTitle').textContent=track.name+' · '+level.id+' 星';
 $('clock').textContent='00:00 / '+format(chart.duration);
 if(!running){$('score').textContent='000000';$('combo').textContent='0';$('accuracy').textContent='—';$('progressFill').style.width='0%';}
}
function pos(n){
 // Separate lanes, alternating upper/lower positions; same-time chords never overlap.
 const i=level.keys.indexOf(n.key),columns=level.keys.length;
 const x=columns===2?[25,75][i]:[15,37,63,85][i];
 const laneIndex=chart.notes.slice(0,n.id).filter(note=>note.key===n.key).length;
 const y=25+(laneIndex%4)*19;
 return {x,y};
}
function makeNote(n){
 const el=document.createElement('button'),p=pos(n);
 el.className='note';el.dataset.id=n.id;el.dataset.key=n.key;el.setAttribute('aria-label','击拍 '+n.key);
 el.style.left=p.x+'%';el.style.top=p.y+'%';el.innerHTML='<span class="ring"></span><span>'+n.key+'</span>';
 el.addEventListener('pointerdown',e=>{e.preventDefault();hit(n.key,n.id);});
 $('targets').append(el);nodes.set(n.id,el);return el;
}
function clearNotes(){for(const el of nodes.values())el.remove();nodes.clear();}
function feedback(r){
 if(!r)return;
 const j=$('judgment');j.textContent=r.grade+(r.grade==='Miss'?'':r.error!==null?' · '+(r.error>0?'+':'')+r.error+'ms':'');j.style.color=r.grade==='Miss'?'var(--danger)':r.grade==='Perfect'?'var(--gold)':'var(--green)';j.classList.add('show');lastJudgment=performance.now();
}
function updateStats(){
 const s=round.summary();
 $('score').textContent=String(s.score).padStart(6,'0');$('combo').textContent=s.combo;
 $('accuracy').textContent=s.done?Math.round(s.score/(s.done*1000)*100)+'%':'—';
}
function hit(key,id){
 if(!running||!level.keys.includes(key))return;
 const time=(performance.now()-startAt)/1000+offset/1000;
 if(time<0)return;
 const note=id===undefined?null:chart.notes[id];
 let r;
 if(note){
  if(round.results.has(id)||note.key!==key)return;
  const delta=time-note.time,abs=Math.abs(delta),[p,g,good]=level.windows;
  if(abs<=good)r=round.record(note,abs<=p?'Perfect':abs<=g?'Great':'Good',Math.round(delta*1000));
 }else r=round.hit(key,time);
 if(r){feedback(r);updateStats();const node=nodes.get(r.id);node?.remove();nodes.delete(r.id);}
 const pad=$('pad').querySelector('[data-key="'+key+'"]');pad?.classList.add('flash');setTimeout(()=>pad?.classList.remove('flash'),120);
}
function dance(time){
 if(reduced.matches)return;
 const b=Math.max(0,time)*track.bpm/60,beat=b*Math.PI*2,phrase=b*Math.PI/4;
 const motion=level.id===1?1:1+level.id*.1;
 $('duet').setAttribute('transform','translate('+(450+Math.sin(phrase)*84*motion)+' '+(412+Math.sin(beat)*3)+') scale('+(1+Math.sin(phrase)*.08)+')');
 $('dancerA').setAttribute('transform','translate('+(-44+Math.sin(beat/2)*7)+' 0) rotate('+Math.sin(beat/2)*9*motion+' 0 -95)');
 $('dancerB').setAttribute('transform','translate('+(44-Math.sin(beat/2)*7)+' 0) rotate('+(-Math.sin(beat/2)*12*motion)+' 0 -95)');
 $('aArms').setAttribute('transform','rotate('+Math.sin(beat/2+1)*12+' 0 -155)');
 $('bArms').setAttribute('transform','rotate('+Math.sin(beat/2-1)*13+' 0 -153)');
 $('aLegs').setAttribute('transform','rotate('+Math.sin(beat/2)*7+' 0 -89)');
 $('bLegs').setAttribute('transform','rotate('+Math.sin(beat/2+Math.PI)*9+' 0 -65)');
 $('skirt').setAttribute('transform','skewX('+Math.sin(beat/2)*8+')');
}
function frame(now){
 if(!running)return;
 const elapsed=(now-startAt)/1000,t=elapsed+offset/1000;
 if(elapsed<0){
  $('judgment').textContent=String(Math.ceil(-elapsed));$('judgment').style.color='var(--gold)';$('judgment').classList.add('show');
  $('status').textContent='倒计时 · 准备起舞';
 }else{
  if($('status').textContent.startsWith('倒计时')){$('status').textContent='舞曲进行中 · 击中收圈';$('judgment').classList.remove('show');}
  if(round.advance(t)){feedback(round.last);updateStats();}
  if(now-lastJudgment>650)$('judgment').classList.remove('show');
 }
 for(const n of chart.notes){
  const delta=n.time-t;
  if(round.results.has(n.id)||delta>level.lookahead||delta<-level.windows[2]){if(nodes.has(n.id)){nodes.get(n.id).remove();nodes.delete(n.id);}continue;}
  const el=nodes.get(n.id)||makeNote(n);
  el.style.setProperty('--scale',String(1+Math.max(0,delta)/level.lookahead*1.55));
  el.classList.toggle('hot',Math.abs(delta)<=level.windows[0]);
 }
 dance(elapsed);
 $('clock').textContent=format(elapsed)+' / '+format(chart.duration);
 $('progressFill').style.width=Math.min(100,Math.max(0,elapsed/chart.duration*100))+'%';
 if(elapsed>=chart.duration+.25){finish(true);return;}
 raf=requestAnimationFrame(frame);
}
async function start(){
 if(running||starting)return;
 starting=true;$('start').disabled=true;$('overlayStart').disabled=true;
 try{await audio.unlock();audio.volume(Number($('volume').value));}catch(e){$('status').textContent='音频未启动：'+e.message;}
 starting=false;$('overlayStart').disabled=false;
 round=new Round(chart);running=true;startAt=performance.now()+3000;lastJudgment=0;
 $('overlay').hidden=true;$('report').hidden=true;$('start').disabled=true;$('stop').disabled=false;
 selection();updateStats();clearNotes();
 audio.play(track,startAt,performance.now());raf=requestAnimationFrame(frame);
}
function finish(completed){
 if(!running)return;
 running=false;cancelAnimationFrame(raf);audio.stop();clearNotes();
 if(completed)round.advance(Infinity);
 const s=round.summary();
 $('report').hidden=false;$('results').innerHTML=[['总分',s.score],['最高连击',s.maxCombo],['Perfect',s.counts.Perfect],['Great',s.counts.Great],['Good',s.counts.Good],['Miss',s.counts.Miss]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
 selection();updateStats();
 $('accuracy').textContent=Math.round((completed?s.accuracy:s.done?s.score/(s.done*1000):0)*100)+'%';
 $('progressFill').style.width=completed?'100%':'0%';
 if(completed)$('clock').textContent=format(chart.duration)+' / '+format(chart.duration);
 $('start').disabled=false;$('stop').disabled=true;$('judgment').classList.remove('show');
 $('overlay').hidden=false;$('overlay').querySelector('h3').textContent=completed?'舞曲结束':'练习已结束';
 $('overlay').querySelector('p:not(.eyebrow)').textContent=completed?'成绩 '+s.score+' · 准确率 '+Math.round(s.accuracy*100)+'%':'可重新选择舞曲与难度，再开始练习。';
 $('overlayStart').textContent='再跳一次';$('status').textContent=completed?'练习完成 · 查看下方成绩':'已结束练习';
}
$('tracks').addEventListener('click',e=>{const b=e.target.closest('[data-track]');if(!b||running||starting)return;track=TRACKS.find(t=>t.id===b.dataset.track);selection();});
$('levels').addEventListener('click',e=>{const b=e.target.closest('[data-level]');if(!b||running||starting)return;level=LEVELS.find(l=>l.id===Number(b.dataset.level));selection();});
$('pad').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-key]');if(b){e.preventDefault();hit(b.dataset.key);}});
window.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;const k=e.key.toUpperCase();if(running&&level.keys.includes(k)){e.preventDefault();hit(k);}if(e.key==='Escape')finish(false);});
$('start').addEventListener('click',start);$('overlayStart').addEventListener('click',start);$('stop').addEventListener('click',()=>finish(false));
$('volume').addEventListener('input',e=>audio.volume(Number(e.target.value)));
$('offset').addEventListener('input',e=>{offset=Number(e.target.value);$('offsetValue').textContent=offset+' ms';});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)finish(false);});
selection();
