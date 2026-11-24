(() => {
 'use strict';
 const $=id=>document.getElementById(id),audio=$('danceAudio');
 const state={actors:[],song:null,room:null,catalog:null,ready:false,leadSex:ballroomStored('ballroom.leadSex','male'),view:'duet',sceneRevision:0,songRevision:0};
 if(!['male','female'].includes(state.leadSex))state.leadSex='male';
 let renderer,scene,camera,controls,roomObject,shadows=[];
 const position=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Vector3();
 function loading(message){state.ready=false;$('danceLoading').hidden=false;$('loadingMessage').textContent=message;$('retryDance').hidden=true;$('danceLoading').classList.remove('is-error');enableControls(false)}
 function failure(error){console.error(error);state.ready=false;audio.pause();$('danceLoading').hidden=false;$('loadingMessage').textContent=error.message||'舞厅暂时未能打开，请重试';$('retryDance').hidden=false;$('danceLoading').classList.add('is-error');enableControls(false)}
 function enableControls(enabled){for(const id of ['playDance','restartDance','nextDance','swapRoles','danceProgress','savedLooks'])$(id).disabled=!enabled}
 function ready(){if(!state.actors.length||!state.room||!state.song)return;state.ready=true;$('danceLoading').hidden=true;enableControls(true);updateTransport()}
 function timeLabel(seconds){const t=Math.floor(Math.max(0,seconds||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
 function updateTransport(){
  const playing=!audio.paused&&!audio.ended;$('playGlyph').textContent=playing?'Ⅱ':'▶';$('playDance').setAttribute('aria-label',playing?'暂停共舞':'开始共舞');
  $('danceState').textContent=playing?'舞曲流淌，两人同步起舞':audio.ended?'这一曲结束了，再跳一支吧':'点击播放，与舞伴再次相逢';
 }
 function updateTimeline(){
  const duration=Number.isFinite(audio.duration)?audio.duration:state.song?.duration||0;
  $('duration').textContent=timeLabel(duration);$('elapsed').textContent=timeLabel(audio.currentTime);
  $('danceProgress').max=duration||100;$('danceProgress').value=audio.currentTime;
  $('danceProgress').setAttribute('aria-valuetext',timeLabel(audio.currentTime)+' / '+timeLabel(duration))
 }
 function pose(){BallroomTiming.applyPairTime(state.actors,audio.currentTime,state.song?.offset||0);state.actors.forEach(actor=>actor.root.updateMatrixWorld(true))}
 function pairTarget(){target.set(0,0,0);for(const actor of state.actors){actor.rig.get('bip001')[0].getWorldPosition(position);target.add(position)}return target.multiplyScalar(1/state.actors.length).add(new THREE.Vector3(0,2,0))}
 function frameView(view=state.view){
  if(!state.actors.length)return;
  state.view=view;pose();pairTarget();controls.target.copy(target);
  camera.position.copy(target).add(view==='hall'?new THREE.Vector3(71,53,-87):new THREE.Vector3(29,17,-48));
  controls.update();$('viewDuet').setAttribute('aria-pressed',String(view==='duet'));$('viewHall').setAttribute('aria-pressed',String(view==='hall'))
 }
 function initRenderer(){
  scene=new THREE.Scene();scene.background=new THREE.Color('#191923');
  camera=new THREE.PerspectiveCamera(39,innerWidth/innerHeight,.15,1600);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  $('ballroomStage').append(renderer.domElement);
  controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.09;controls.minDistance=25;controls.maxDistance=200;controls.maxPolarAngle=Math.PI*.49;controls.enablePan=false;controls.target.set(15,22,-15);
  scene.add(new THREE.HemisphereLight(0xfff4df,0x777a91,1.03));
  const key=new THREE.DirectionalLight(0xffe6c5,.8);key.position.set(45,100,-25);scene.add(key);
  const fill=new THREE.DirectionalLight(0xc5d5ff,.35);fill.position.set(-50,45,30);scene.add(fill);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,5,64,64,63);gradient.addColorStop(0,'rgba(22,14,12,.25)');gradient.addColorStop(1,'rgba(22,14,12,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  shadows=[0,1].map(()=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();failure(Error('画面暂时中断，请重新进入舞厅'))});
  renderer.setAnimationLoop(()=>{
   if(state.actors.length&&state.song){
    pose();pairTarget();delta.subVectors(target,controls.target);camera.position.add(delta);controls.target.copy(target);
    state.actors.forEach((actor,i)=>{actor.rig.get('bip001')[0].getWorldPosition(position);shadows[i].position.set(position.x,(state.room?.origin[1]||0)+.035,position.z)})
   }
   controls.update();renderer.render(scene,camera)
  })
 }
 async function setRoom(room){
  const revision=++state.sceneRevision;const wasPlaying=!audio.paused;audio.pause();loading('正在打开'+room.title+'…');
  const gltf=await new THREE.GLTFLoader().loadAsync(room.url);
  if(revision!==state.sceneRevision){disposeBallroomObject(gltf.scene);return}
  disposeBallroomObject(roomObject);roomObject=gltf.scene;scene.add(roomObject);state.room=room;
  scene.background.set(room.id==='wuhui_xingkong'?'#141b35':'#261c16');
  for(const actor of state.actors)actor.root.position.fromArray(room.origin);
  for(const button of $('sceneChoices').children)button.setAttribute('aria-pressed',String(button.dataset.scene===room.id));
  ballroomSave('ballroom.scene',room.id);frameView();ready();
  if(wasPlaying&&state.ready)audio.play().catch(failure)
 }
 async function loadActors(){
  loading('巫师们正在换上舞会装扮…');audio.pause();
  // Both independent rigs must be ready before either appears on the dance floor.
  const results=await Promise.allSettled(['male','female'].map(sex=>createBallroomAvatar(sex,$('savedLooks').checked)));
  const failed=results.find(result=>result.status==='rejected');
  if(failed){results.forEach(result=>{if(result.status==='fulfilled')result.value.dispose()});throw failed.reason}
  state.actors.forEach(actor=>actor.dispose());state.actors=results.map(result=>result.value);
  for(const actor of state.actors){scene.add(actor.root);if(state.room)actor.root.position.fromArray(state.room.origin)}
  ballroomSave('ballroom.savedLooks',$('savedLooks').checked)
 }
 async function selectSong(song,{resume=false,at=0}={}){
  if(!state.actors.length)return;
  const revision=++state.songRevision;audio.pause();loading('正在准备《'+song.title.split('：').pop()+'》的双人舞姿…');
  const clips=await Promise.all(state.actors.map(actor=>ballroomClip(actor,actor.sex===state.leadSex?song.lead:song.follow)));
  if(revision!==state.songRevision)return;
  state.actors.forEach((actor,i)=>{
   actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.root);actor.clip=clips[i];
   actor.action=actor.mixer.clipAction(clips[i]);actor.action.play()
  });
  state.song=song;
  // Keep seeking disabled until metadata arrives, so a late load cannot reset a user's seek.
  await new Promise((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timer);audio.removeEventListener('loadedmetadata',loaded);audio.removeEventListener('error',failed)};
   const loaded=()=>{cleanup();resolve()};
   const failed=()=>{cleanup();reject(Error('舞曲音频读取失败，请重新进入舞厅'))};
   const timer=setTimeout(()=>{cleanup();reject(Error('舞曲音频读取超时，请检查网络后重试'))},30000);
   audio.addEventListener('loadedmetadata',loaded);audio.addEventListener('error',failed);
   audio.src=song.audio;audio.load()
  });
  if(revision!==state.songRevision)return;
  audio.currentTime=Math.min(at,Math.max(0,audio.duration-.001));pose();
  $('playingTitle').textContent=song.title;$('playingArt').src=song.poster;
  $('leadName').textContent=state.leadSex==='male'?'男巫师':'女巫师';$('followName').textContent=state.leadSex==='male'?'女巫师':'男巫师';
  ballroomSave('ballroom.song',song.id);ballroomSave('ballroom.leadSex',state.leadSex);
  for(const button of $('songList').querySelectorAll('button'))button.setAttribute('aria-current',String(button.dataset.song===song.id));
  frameView();updateTimeline();ready();if(resume)await audio.play()
 }
 function showSongs(){
  const search=$('songSearch').value.trim().toLowerCase();$('songList').replaceChildren();
  const songs=state.catalog.songs.filter(song=>song.title.toLowerCase().includes(search));$('songCount').textContent=songs.length+' 支';
  for(const song of songs){
   const button=document.createElement('button');button.className='song-card';button.dataset.song=song.id;button.setAttribute('aria-label',song.title);button.setAttribute('aria-current',String(song.id===state.song?.id));
   const art=new Image();art.alt='';art.src=song.poster;art.loading='lazy';
   const copy=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');
   title.textContent=song.title.split('：').pop();meta.textContent=song.title.includes('：')?song.title.split('：')[0]+' · '+timeLabel(song.duration):timeLabel(song.duration)+' · 双人共舞';
   copy.append(title,meta);button.append(art,copy);button.onclick=()=>selectSong(song,{resume:!audio.paused}).catch(failure);$('songList').append(button)
  }
  if(!songs.length){const p=document.createElement('p');p.className='no-songs';p.textContent='没有找到这支舞曲，试试其他名字。';$('songList').append(p)}
 }
 async function togglePlay(){if(!state.ready)return;if(audio.paused){if(audio.ended)audio.currentTime=0;await audio.play()}else audio.pause()}
 function bindUI(){
  audio.volume=ballroomStored('ballroom.volume',.7);$('danceVolume').value=audio.volume;
  $('savedLooks').checked=ballroomStored('ballroom.savedLooks',true);
  $('playDance').onclick=()=>togglePlay().catch(failure);
  $('restartDance').onclick=()=>{audio.currentTime=0;pose();updateTimeline()};
  $('nextDance').onclick=()=>{const songs=state.catalog.songs;selectSong(songs[(songs.indexOf(state.song)+1)%songs.length],{resume:!audio.paused}).catch(failure)};
  $('swapRoles').onclick=()=>{const resume=!audio.paused,at=audio.currentTime;state.leadSex=state.leadSex==='male'?'female':'male';selectSong(state.song,{resume,at}).catch(failure)};
  $('savedLooks').onchange=()=>{const song=state.song;loadActors().then(()=>selectSong(song)).catch(failure)};
  $('danceProgress').oninput=()=>{audio.currentTime=+$('danceProgress').value;pose();updateTimeline()};
  $('danceVolume').oninput=()=>{audio.volume=+$('danceVolume').value;ballroomSave('ballroom.volume',audio.volume)};
  for(const event of ['play','pause','ended'])audio.addEventListener(event,updateTransport);
  for(const event of ['timeupdate','durationchange','seeked'])audio.addEventListener(event,updateTimeline);
  audio.addEventListener('error',()=>{if(state.song)failure(Error('这支舞曲暂时无法播放，请检查网络后重新进入'))});
  audio.addEventListener('waiting',()=>{if(!audio.paused)$('danceState').textContent='正在等待音乐缓冲…'});
  audio.addEventListener('playing',updateTransport);
  $('songSearch').oninput=showSongs;
  $('toggleSongs').onclick=()=>{$('songPanel').hidden=!$('songPanel').hidden;$('toggleSongs').setAttribute('aria-expanded',String(!$('songPanel').hidden));$('toggleSongs').querySelector('b').textContent=$('songPanel').hidden?'+':'−'};
  $('togglePartners').onclick=()=>{const expanded=$('togglePartners').getAttribute('aria-expanded')!=='true';$('togglePartners').setAttribute('aria-expanded',String(expanded));$('partnerPanel').classList.toggle('mobile-open',expanded)};
  if(innerWidth<=740){$('songPanel').hidden=true;$('toggleSongs').setAttribute('aria-expanded','false');$('toggleSongs').querySelector('b').textContent='+'}
  $('viewDuet').onclick=()=>frameView('duet');$('viewHall').onclick=()=>frameView('hall');$('retryDance').onclick=()=>location.reload();
  window.addEventListener('keydown',event=>{if(event.code==='Space'&&!/INPUT|BUTTON|TEXTAREA|SELECT/.test(event.target.tagName)){event.preventDefault();togglePlay().catch(failure)}});
  window.addEventListener('pagehide',()=>audio.pause())
 }
 async function init(){
  initRenderer();bindUI();
  const response=await fetch('ballroom/catalog.json');if(!response.ok)throw Error('舞曲目录暂时无法读取');state.catalog=await response.json();showSongs();
  for(const room of state.catalog.scenes){const button=document.createElement('button');button.textContent=room.title;button.dataset.scene=room.id;button.setAttribute('aria-pressed','false');button.onclick=()=>setRoom(room).catch(failure);$('sceneChoices').append(button)}
  const room=state.catalog.scenes.find(room=>room.id===ballroomStored('ballroom.scene',''))||state.catalog.scenes[0];
  const song=state.catalog.songs.find(song=>song.id===ballroomStored('ballroom.song',''))||state.catalog.songs[0];
  await Promise.all([setRoom(room),loadActors()]);await selectSong(song);
  // Read-only inspection surface for verifying paired bones and the shared audio clock.
  window.ballroom={state,scene,camera,renderer,controls,audio};
 }
 init().catch(failure)
})();
