export async function dialoguePlayer({renderer,camera,stage,audio,status,render}) {
  const byId = id => document.getElementById(id);
  new ResizeObserver(()=>{camera.aspect=stage.clientWidth/Math.max(1,stage.clientHeight);
    renderer.setSize(stage.clientWidth,stage.clientHeight,false);render()}).observe(stage);
  async function play(){
    if(audio.ended)audio.currentTime=0;
    try{await audio.play()}catch{status.hidden=false;status.textContent='原声播放失败，请再次点击播放'}
  }
  byId('play').onclick=()=>audio.paused?play():audio.pause();
  byId('restart').onclick=()=>{audio.currentTime=0;play()};
  byId('sound').onclick=()=>{audio.muted=!audio.muted;byId('sound').setAttribute('aria-pressed',String(audio.muted));byId('sound').textContent=audio.muted?'开启声音':'静音'};
  const subtitles=byId('subtitles');
  if(subtitles)subtitles.onclick=()=>{const box=byId('captions');box.hidden=!box.hidden;subtitles.setAttribute('aria-pressed',String(!box.hidden))};
  byId('seek').oninput=e=>{audio.currentTime=Number(e.target.value);render()};
  audio.onseeked=render;
  audio.onplay=()=>{byId('play').textContent='暂停';status.hidden=true;renderer.setAnimationLoop(render)};
  audio.onpause=audio.onended=()=>{renderer.setAnimationLoop(null);byId('play').textContent=audio.ended?'再看一次':'播放';render()};
  window.addEventListener('pagehide',()=>audio.pause());
  if (!audio.readyState) await new Promise((ok,fail)=>{
    if(audio.error)return fail(Error('对白原声读取失败'));
    audio.addEventListener('loadedmetadata',ok,{once:true});audio.addEventListener('error',()=>fail(Error('对白原声读取失败')),{once:true})
  });
  byId('seek').max=audio.duration;
  ['play','restart','seek'].forEach(id=>{byId(id).disabled=false});
  render();status.hidden=true;
}
