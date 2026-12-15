(function(scope){
 'use strict';
 scope.createRhythmUI=function({audio,isReady,onStart,onHit}){
  const $=id=>document.getElementById(id),field=$('rhythmField'),nodes=new Map();
  let source=null,chart=null,round=null,active=false,started=false,ended=false,lastTime=0,latency=Number(ballroomStored('ballroom.latency',0))||0;
  latency=Math.max(-250,Math.min(250,latency));
  let width=field.clientWidth,height=field.clientHeight;
  // Some archived cues start before the music. Run the silent count-in on the
  // media clock too, so a pause or a buffering event freezes the approach rings.
  let countIn=0,mutedBeforeCountIn=false;
  function endCountIn(){
   if(!countIn)return;
   audio.muted=mutedBeforeCountIn;countIn=0
  }
  const correctedTime=()=>audio.currentTime-countIn-latency/1000;
  const gestures=new Map(),pendingSlides=new Set();
  let byId=new Map();
  function clearNotes(){gestures.clear();pendingSlides.clear();nodes.clear();field.replaceChildren()}
  function updateBest(){const best=chart?ballroomStored('ballroom.best.'+chart.id,null):null;$('rhythmBest').textContent=best?best.score.toLocaleString():'—'}
  function hud(){
   if(!round||!chart){
    $('rhythmScore').textContent='0';$('rhythmCombo').textContent='0';$('rhythmProgress').textContent='0 / 0';$('rhythmPractice').hidden=true;return
   }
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
   chart=BallroomRhythm.chooseLayout(source);byId=new Map((chart?.notes||[]).map(n=>[n.id,n]));
   endCountIn();round=chart?new BallroomRhythm.Round(chart):null;started=false;ended=false;lastTime=0;clearNotes();
   $('rhythmResult').hidden=true;$('rhythmIntro').hidden=!active||!chart;$('rhythmPause').hidden=true;hud();updateBest()
  }
  // Reserve time for input already queued behind an expensive scene frame.
  // This changes when a Miss is finalized, not the chart's judgement windows.
  const dispatchGrace=.30;
  function inputTime(event){
   const now=performance.now(),stamp=event?.timeStamp;
   const delay=stamp>0&&stamp<=now?Math.min(dispatchGrace,(now-stamp)/1000):0;
   return correctedTime()-delay*audio.playbackRate
  }
  function canHit(){
   return active&&round&&started&&!ended&&!audio.paused&&!audio.seeking&&audio.readyState>=3&&isReady()
  }
  function judgeFeedback(note,result){
   if(result&&result.grade!=='Miss')onHit?.(result.grade);
   feedback(result,note);return result
  }
  function hit(note,event,time=inputTime(event)){
   if(!canHit())return;
   event?.preventDefault();event?.stopPropagation();
   return judgeFeedback(note,round.hit(note.id,time))
  }
  // Chrome's touch target adjustment and overlapping buttons can both retarget
  // a contact. Resolve each pointer from its original viewport coordinates.
  window.addEventListener('pointerdown',event=>{
   if(!canHit()||event.button!==0||!event.target.closest?.('#rhythmField,#ballroomStage'))return;
   const bounds=field.getBoundingClientRect(),t=inputTime(event);
   const radius=event.pointerType==='mouse'?43:52;
   const x=event.clientX-bounds.left,y=event.clientY-bounds.top;
   const note=BallroomRhythm.pickNote(round,t,x,y,width,height,radius);
   if(!note)return;
   event.preventDefault();event.stopPropagation();
   if(chart.earlyGreat===undefined&&t<note.time-chart.windows.Good-1e-7){
    const button=nodes.get(note.id);
    if(button){
     button.classList.add('early-tap');
     setTimeout(()=>button.classList.remove('early-tap'),160)
    }
    return
   }
   const result=hit(note,event,t);
   if(note.next&&result&&result.grade!=='Miss'){
    field.setPointerCapture(event.pointerId);
    gestures.set(event.pointerId,{next:note.next,x:event.clientX,y:event.clientY,radius});
    if(note.type===3)for(let id=note.next;id;id=byId.get(id).next)pendingSlides.add(id)
   }
  },{capture:true,passive:false});
  function makeNote(note,index){
   const button=document.createElement('button');button.className='rhythm-note';button.dataset.note=note.id;button.setAttribute('aria-label','第 '+(index+1)+' 拍，光环合拢时点击');
   const center=document.createElement('img');center.src='ballroom/ui/pic_wuhuixiaoyouxi_quan_01.webp';center.alt='';center.draggable=false;
   const ring=document.createElement('i');ring.className='approach-ring';ring.setAttribute('aria-hidden','true');
   const number=document.createElement('b');
   const gesture=note.type===2?'按住':note.type===3?'滑动':'';
   number.textContent=gesture||index+1;
   if(gesture){button.dataset.gesture=note.type;button.setAttribute('aria-label',gesture+' · 第 '+(index+1)+' 拍')}
   // Dense patterns can revisit the same spot before the preceding ring closes.
   button.style.zIndex=chart.notes.length-index;
   if(note.previous)button.classList.add('continuation');
   if(note.type===3&&note.next){
    const guide=document.createElement('i');guide.className='slide-guide';guide.setAttribute('aria-hidden','true');button.append(guide)
   }
   button.append(center,ring,number);
   button.onclick=event=>{if(event.detail===0)hit(note,event)};
   nodes.set(note.id,button);field.append(button);return button
  }
  function endGesture(pointer){
   const gesture=gestures.get(pointer);
   for(let id=gesture?.next;id;id=byId.get(id).next)pendingSlides.delete(id);
   gestures.delete(pointer)
  }
  function followGesture(pointer,gesture,t,bounds,x=gesture.x,y=gesture.y,releasing=false){
   if(!canHit())return;
   let fromX=gesture.x,fromY=gesture.y;
   gesture.x=x;gesture.y=y;
   while(gesture.next){
    const note=byId.get(gesture.next);
    if(!round.results.has(note.id)){
     const point=BallroomRhythm.chartPoint(note,chart,width,height);
     const cx=bounds.left+point.x,cy=bounds.top+point.y;
     if(note.type===3){
      // Sweep the travelled segment in chart order, even when the browser
      // batches a quick drag into a single move. A stationary touch cannot score.
      const dx=x-fromX,dy=y-fromY,lengthSquared=dx*dx+dy*dy;
      if(!lengthSquared)break;
      const projection=((cx-fromX)*dx+(cy-fromY)*dy)/lengthSquared;
      if(projection<=0)break;
      const fraction=Math.min(1,projection);
      fromX+=fraction*dx;fromY+=fraction*dy;
      if(Math.hypot(fromX-cx,fromY-cy)>gesture.radius)break;
      judgeFeedback(note,round.crossSlide(note,t))
     }else{
      const early=releasing&&!note.next?(chart.earlyGreat===undefined?chart.windows.Good:chart.leadIn):0;
      if(t<note.time-early||Math.hypot(x-cx,y-cy)>gesture.radius||!hit(note,null,t))break
     }
    }
    pendingSlides.delete(note.id);
    gesture.next=note.next
   }
   if(!gesture.next)endGesture(pointer)
  }
  function samplePointer(event,releasing){
   const pointer=event.pointerId,gesture=gestures.get(pointer);
   if(!gesture)return;
   const bounds=field.getBoundingClientRect();
   for(const sample of event.getCoalescedEvents?.()||[]){
    followGesture(pointer,gesture,inputTime(sample),bounds,sample.clientX,sample.clientY)
   }
   followGesture(pointer,gesture,inputTime(event),bounds,event.clientX,event.clientY,releasing);
   if(releasing)endGesture(pointer)
  }
  // Track claimed pointers even when a browser delivers a move to the canvas
  // during the transition to pointer capture.
  window.addEventListener('pointermove',event=>samplePointer(event,false),true);
  window.addEventListener('pointerup',event=>samplePointer(event,true),true);
  window.addEventListener('pointercancel',event=>endGesture(event.pointerId),true);
  field.onlostpointercapture=event=>endGesture(event.pointerId);
  function tick(){
   if(!active||!chart||!round||!started||ended)return;
   if(countIn&&audio.currentTime>=countIn){
    const overshoot=audio.currentTime-countIn;
    audio.currentTime=overshoot;endCountIn()
   }
   const t=correctedTime();
   if(t<lastTime-.12){round.seek(t);clearNotes();hud()}
   lastTime=t;
   const playing=!audio.paused&&!audio.seeking&&audio.readyState>=3&&isReady();
   if(playing&&gestures.size){
    const bounds=field.getBoundingClientRect();
    for(const [pointer,gesture] of gestures)followGesture(pointer,gesture,t,bounds)
   }
   if(playing)for(const result of round.advance(t-dispatchGrace*audio.playbackRate,pendingSlides))feedback(result,chart.notes.find(n=>n.id===result.id));
   const nextSlides=new Set();
   for(const gesture of gestures.values())if(pendingSlides.has(gesture.next))nextSlides.add(gesture.next);
   chart.notes.forEach((note,index)=>{
    const follow=nextSlides.has(note.id);
    if(round.results.has(note.id))return;
    if(!follow&&(note.time-t>chart.leadIn||t>note.time+chart.windows.Good)){
     nodes.get(note.id)?.remove();nodes.delete(note.id);return
    }
    const button=nodes.get(note.id)||makeNote(note,index),p=BallroomRhythm.chartPoint(note,chart,width,height),remaining=follow?0:Math.max(0,(note.time-t)/chart.leadIn);
    button.style.left=p.x+'px';button.style.top=p.y+'px';button.style.setProperty('--approach',1+remaining*1.65);button.style.setProperty('--note-opacity',Math.min(1,(1-remaining)*5+.15));
    if(note.type===3&&note.next){
     const next=BallroomRhythm.chartPoint(byId.get(note.next),chart,width,height),guide=button.querySelector('.slide-guide');
     guide.style.width=Math.hypot(next.x-p.x,next.y-p.y)+'px';
     guide.style.transform='rotate('+Math.atan2(next.y-p.y,next.x-p.x)+'rad)'
    }
    button.classList.toggle('in-window',t>=note.time-(chart.earlyGreat??chart.windows.Good));button.disabled=!playing
   })
  }
  function complete(){
   if(!active||!chart||!started||!round||ended)return;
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
   if(!active||!chart||!round)return;
   if(audio.paused){gestures.clear();pendingSlides.clear()}
   if(!audio.paused&&!started){
    if(audio.currentTime<.2 && chart.notes[0].time<chart.leadIn){
     countIn=chart.leadIn-chart.notes[0].time;mutedBeforeCountIn=audio.muted;audio.muted=true
    }
    started=true;$('rhythmIntro').hidden=true;lastTime=correctedTime();if(audio.currentTime>.2)round.seek(correctedTime())}
   $('rhythmPause').hidden=!started||ended||!audio.paused;
   $('rhythmCalibration').disabled=started&&!audio.paused&&!ended
  }
  $('startRhythm').onclick=()=>onStart();$('resumeRhythm').onclick=()=>onStart();
  $('rhythmCalibration').value=latency;$('latencyValue').textContent=(latency>0?'+':'')+latency+' ms';
  $('rhythmCalibration').oninput=event=>{
   latency=+event.target.value;ballroomSave('ballroom.latency',latency);$('latencyValue').textContent=(latency>0?'+':'')+latency+' ms';
   if(round&&started&&!ended){round.practice=true;hud()}
  };
  new ResizeObserver(()=>{width=field.clientWidth;height=field.clientHeight}).observe(field);
  window.addEventListener('keydown',event=>{
   if(event.repeat||!/^(KeyF|KeyJ)$/.test(event.code)||/INPUT|TEXTAREA|SELECT/.test(event.target.tagName))return;
   if(!canHit())return;
   const t=inputTime(event),lookahead=chart.earlyGreat===undefined?chart.windows.Good:chart.leadIn;
   const note=chart.notes.filter(n=>!round.results.has(n.id)&&n.time-t<=lookahead&&t-n.time<=chart.windows.Good)
    .sort((a,b)=>Math.abs(a.time-t)-Math.abs(b.time-t))[0];
   if(note)hit(note,event,t)
  });
  audio.addEventListener('play',transport);audio.addEventListener('pause',transport);audio.addEventListener('ended',complete);
  return {
   load(value){source=value;reset()},setActive(value){active=value;document.body.classList.toggle('rhythm-mode',value);$('rhythmLayer').hidden=!value;reset()},
   reset,tick,transport,complete,
   seek(){endCountIn();if(active&&chart&&round){round.seek(correctedTime());started=true;ended=false;clearNotes();$('rhythmIntro').hidden=true;$('rhythmResult').hidden=true;lastTime=correctedTime();hud();transport()}},
   get round(){return round},get active(){return active},get musicTime(){return Math.max(0,audio.currentTime-countIn)}
  }
 }
})(globalThis);
