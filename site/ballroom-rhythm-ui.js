(function(scope){
 'use strict';
 scope.createRhythmUI=function({audio,isReady,onStart}){
  const $=id=>document.getElementById(id),field=$('rhythmField'),nodes=new Map();
  let chart=null,round=null,active=false,started=false,ended=false,lastTime=0,latency=Number(ballroomStored('ballroom.latency',0))||0;
  latency=Math.max(-250,Math.min(250,latency));
  let width=field.clientWidth,height=field.clientHeight;
  const correctedTime=()=>audio.currentTime-latency/1000;
  function clearNotes(){nodes.clear();field.replaceChildren()}
  function updateBest(){const best=chart?ballroomStored('ballroom.best.'+chart.id,null):null;$('rhythmBest').textContent=best?best.score.toLocaleString():'—'}
  function hud(){
   if(!round)return;
   $('rhythmScore').textContent=round.score.toLocaleString();$('rhythmCombo').textContent=String(round.combo);$('rhythmProgress').textContent=round.results.size+' / '+chart.notes.length;
   $('rhythmPractice').hidden=!round.practice
  }
  function feedback(result,note){
   if(!result)return;
   nodes.get(result.id)?.remove();nodes.delete(result.id);
   const label=document.createElement('span');label.className='rhythm-judgement '+result.grade.toLowerCase();label.textContent=result.grade;
   const p=BallroomRhythm.chartPoint(note,chart,width,height);label.style.left=p.x+'px';label.style.top=p.y+'px';field.append(label);
   setTimeout(()=>label.remove(),800);hud()
  }
  function reset(){
   if(chart)round=new BallroomRhythm.Round(chart);started=false;ended=false;lastTime=0;clearNotes();
   $('rhythmResult').hidden=true;$('rhythmIntro').hidden=!active;$('rhythmPause').hidden=true;hud();updateBest()
  }
  function hit(note,event){
   event?.preventDefault();event?.stopPropagation();
   if(!active||!started||audio.paused||audio.seeking||audio.readyState<3||ended||!isReady())return;
   // Event timestamps and audio time share the same monotonic page clock on modern browsers.
   const lag=event?.timeStamp?Math.max(0,Math.min(.1,(performance.now()-event.timeStamp)/1000)):0;
   feedback(round.hit(note.id,correctedTime()-lag*audio.playbackRate),note)
  }
  function makeNote(note,index){
   const button=document.createElement('button');button.className='rhythm-note';button.dataset.note=note.id;button.setAttribute('aria-label','第 '+(index+1)+' 拍，光环合拢时点击');
   const center=document.createElement('img');center.src='ballroom/ui/pic_wuhuixiaoyouxi_quan_01.webp';center.alt='';center.draggable=false;
   const ring=document.createElement('i');ring.className='approach-ring';ring.setAttribute('aria-hidden','true');
   const number=document.createElement('b');number.textContent=index+1;button.append(center,ring,number);
   button.onpointerdown=event=>hit(note,event);button.onclick=event=>{if(event.detail===0)hit(note,event)};
   nodes.set(note.id,button);field.append(button);return button
  }
  function tick(){
   if(!active||!round||!started||ended)return;
   const t=correctedTime();
   if(t<lastTime-.12){round.seek(t);clearNotes();hud()}
   lastTime=t;
   const playing=!audio.paused&&!audio.seeking&&audio.readyState>=3&&isReady();
   if(playing)for(const result of round.advance(t))feedback(result,chart.notes.find(n=>n.id===result.id));
   chart.notes.forEach((note,index)=>{
    if(round.results.has(note.id)||note.time-t>chart.leadIn||t>note.time+chart.windows.Good)return;
    const button=nodes.get(note.id)||makeNote(note,index),p=BallroomRhythm.chartPoint(note,chart,width,height),remaining=Math.max(0,(note.time-t)/chart.leadIn);
    button.style.left=p.x+'px';button.style.top=p.y+'px';button.style.setProperty('--approach',1+remaining*1.65);button.style.setProperty('--note-opacity',Math.min(1,(1-remaining)*5+.15));
    button.classList.toggle('in-window',Math.abs(note.time-t)<=chart.windows.Good);button.disabled=!playing
   });hud()
  }
  function complete(){
   if(!active||!started||!round||ended)return;
   for(const result of round.advance(Infinity))feedback(result,chart.notes.find(n=>n.id===result.id));
   ended=true;clearNotes();const result=round.finish();
   const best=ballroomStored('ballroom.best.'+chart.id,null),record=!result.practice&&result.complete&&(!best||result.score>best.score);
   if(record)ballroomSave('ballroom.best.'+chart.id,{score:result.score,maxCombo:result.maxCombo,accuracy:result.accuracy,date:new Date().toISOString()});
   $('resultTitle').textContent=result.practice?'这一段练习，留在旋律里':result.counts.Perfect===chart.notes.length?'每一步，都恰逢其时':result.counts.Miss===0?'一曲相伴，全连达成':'这一曲，谢谢你的共舞';
   $('resultScore').textContent=result.score.toLocaleString();$('resultAccuracy').textContent=(result.accuracy*100).toFixed(1)+'%';$('resultCombo').textContent=result.maxCombo;
   for(const grade of ['Perfect','Great','Good','Miss'])$('result'+grade).textContent=result.counts[grade];
   $('resultRecord').textContent=result.practice?'中途调整过进度，本次不计入个人最佳':record?'新的个人最佳 · 已保存在此浏览器':'个人成绩已结算';
   $('rhythmResult').hidden=false;$('rhythmPause').hidden=true;updateBest()
  }
  function transport(){
   if(!active||!chart)return;
   if(!audio.paused&&!started){started=true;$('rhythmIntro').hidden=true;lastTime=correctedTime();if(audio.currentTime>.2)round.seek(correctedTime())}
   $('rhythmPause').hidden=!started||ended||!audio.paused;
   $('rhythmCalibration').disabled=started&&!audio.paused&&!ended
  }
  $('startRhythm').onclick=()=>onStart();$('resumeRhythm').onclick=()=>onStart();
  $('rhythmCalibration').value=latency;$('latencyValue').textContent=(latency>0?'+':'')+latency+' ms';
  $('rhythmCalibration').oninput=event=>{
   latency=+event.target.value;ballroomSave('ballroom.latency',latency);$('latencyValue').textContent=(latency>0?'+':'')+latency+' ms';
   if(started&&!ended){round.practice=true;hud()}
  };
  new ResizeObserver(()=>{width=field.clientWidth;height=field.clientHeight}).observe(field);
  window.addEventListener('keydown',event=>{
   if(event.repeat||!/^(KeyF|KeyJ)$/.test(event.code)||/INPUT|TEXTAREA|SELECT/.test(event.target.tagName))return;
   if(active&&started&&!audio.paused&&!ended){const t=correctedTime(),note=chart.notes.filter(n=>!round.results.has(n.id)&&Math.abs(n.time-t)<=chart.windows.Good).sort((a,b)=>Math.abs(a.time-t)-Math.abs(b.time-t))[0];if(note)hit(note,event)}
  });
  audio.addEventListener('play',transport);audio.addEventListener('pause',transport);audio.addEventListener('ended',complete);
  return {
   load(value){chart=value;reset()},setActive(value){active=value;document.body.classList.toggle('rhythm-mode',value);$('rhythmLayer').hidden=!value;reset()},
   reset,tick,transport,complete,
   seek(){if(active&&chart){round.seek(correctedTime());started=true;ended=false;clearNotes();$('rhythmIntro').hidden=true;$('rhythmResult').hidden=true;lastTime=correctedTime();hud();transport()}},
   get round(){return round},get active(){return active}
  }
 }
})(globalThis);
