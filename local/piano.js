(()=>{
 const $=id=>document.getElementById(id),keys=$('keys');
 const mapping='zsxdcvgbhnjmq2w3er5t6y7u',names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
 const label=n=>names[n%12]+(Math.floor(n/12)-1);
 const samples=new Map(),voices=new Map(),pressed=new Map(),timers=[];
 let ctx,master,base=60,sustain=false,recording=false,events=[],epoch,playing=false;
 function init(){
  if(!ctx){
   ctx=new AudioContext();master=ctx.createGain();master.gain.value=.68;
   const compressor=ctx.createDynamicsCompressor();master.connect(compressor).connect(ctx.destination);
  }
  if(ctx.state==='suspended')ctx.resume();
 }
 function load(n){
  if(!samples.has(n))samples.set(n,fetch('../editable/piano/'+n+'.mp3')
   .then(r=>{if(!r.ok)throw Error('Missing sample '+n);return r.arrayBuffer()})
   .then(data=>ctx.decodeAudioData(data)).catch(e=>{samples.delete(n);$('status').textContent='琴音加载失败，请重新按键';console.warn(e)}));
  return samples.get(n);
 }
 function preview(){
  keys.replaceChildren();let whites=0;
  for(let i=0;i<24;i++){
   const n=base+i,k=document.createElement('button'),sharp=names[n%12].includes('♯');
   k.className=sharp?'black':'white';k.dataset.n=n;k.textContent=mapping[i].toUpperCase();
   k.setAttribute('aria-label',label(n));k.title=label(n);
   if(sharp)k.style.left=(100*whites/14)+'%';else whites++;
   keys.append(k);
  }
  $('lower').disabled=base===48;$('higher').disabled=base===60;
  $('octave').textContent=label(base)+' – '+label(base+23);
 }
 function release(n){
  const v=voices.get(n);if(!v)return;
  voices.delete(n);
  if(v.source){
   const now=ctx.currentTime;
   v.gain.gain.setTargetAtTime(0,now,.068);v.source.stop(now+.4);
  }
 }
 function log(n,on){
  if(!recording)return;
  const now=performance.now();if(!events.length)epoch=now;
  events.push({n,on,t:now-epoch});
 }
 async function down(id,n){
  if(pressed.get(id)===n)return;
  up(id);init();release(n);pressed.set(id,n);log(n,true);
  keys.querySelector('[data-n="'+n+'"]')?.classList.add('down');$('note').textContent=label(n);
  const v={};voices.set(n,v);
  const buffer=await load(n);if(!buffer||voices.get(n)!==v)return;
  v.source=ctx.createBufferSource();v.source.buffer=buffer;v.gain=ctx.createGain();
  v.source.connect(v.gain).connect(master);v.source.start();
  v.source.onended=()=>{if(voices.get(n)===v)voices.delete(n)};
 }
 function up(id){
  const n=pressed.get(id);if(n===undefined)return;
  pressed.delete(id);
  if([...pressed.values()].includes(n))return;
  log(n,false);keys.querySelector('[data-n="'+n+'"]')?.classList.remove('down');
  if(!sustain)release(n);
 }
 function silence(){
  for(const id of pressed.keys())up(id);
  for(const n of voices.keys())release(n);
  timers.splice(0).forEach(clearTimeout);playing=false;$('play').textContent='回放';
 }
 function finish(){
  silence();recording=false;$('rec').textContent='● 录制';$('play').disabled=!events.length;
 }
 $('sit').addEventListener('click',()=>{init();for(let i=0;i<36;i++)load(48+(i+12)%36)});
 $('back').addEventListener('click',finish);addEventListener('blur',finish);
 $('lower').onclick=()=>{silence();base=48;preview()};
 $('higher').onclick=()=>{silence();base=60;preview()};
 $('hold').onclick=()=>{
  sustain=!sustain;$('hold').setAttribute('aria-pressed',String(sustain));
  if(!sustain)for(const n of voices.keys())if(![...pressed.values()].includes(n))release(n);
 };
 $('rec').onclick=()=>{
  if(recording)return finish();
  silence();events=[];recording=true;$('rec').textContent='■ 停止';$('play').disabled=true;
 };
 $('play').onclick=()=>{
  if(playing)return silence();
  silence();playing=true;$('play').textContent='停止';
  for(const {n,on,t} of events)timers.push(setTimeout(()=>on?down('play'+n,n):up('play'+n),t));
  timers.push(setTimeout(silence,events.at(-1).t+600));
 };
 function pointer(e){
  const n=document.elementFromPoint(e.clientX,e.clientY)?.dataset.n;
  if(n)down(e.pointerId,Number(n));else up(e.pointerId);
 }
 keys.onpointerdown=e=>{keys.setPointerCapture(e.pointerId);pointer(e)};
 keys.onpointermove=e=>{if(keys.hasPointerCapture(e.pointerId))pointer(e)};
 keys.onlostpointercapture=keys.onpointerup=keys.onpointercancel=e=>up(e.pointerId);
 keys.onclick=e=>{if(!e.detail&&e.target.dataset.n){down('access',Number(e.target.dataset.n));setTimeout(()=>up('access'),400)}};
 addEventListener('keydown',e=>{
  if($('panel').hidden||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
  if(e.key==='Escape')return $('back').click();
  const i=mapping.indexOf(e.key.toLowerCase());
  if(i>=0){e.preventDefault();down(e.code,base+i)}
 });
 addEventListener('keyup',e=>up(e.code));preview();
})();
