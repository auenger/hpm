(() => {
 'use strict';
 const $=id=>document.getElementById(id),audio=$('danceAudio');
 const state={actors:[],song:null,room:null,catalog:null,ready:false,leadSex:ballroomStored('ballroom.leadSex','male'),view:'duet',sceneRevision:0,songRevision:0,mode:ballroomStored('ballroom.mode','watch'),cameraMode:'manual',cameraPreference:ballroomStored('ballroom.camera','auto'),cameraTrack:null};
 if(!['male','female'].includes(state.leadSex))state.leadSex='male';
 if(!['watch','rhythm'].includes(state.mode))state.mode='watch';
 if(!['auto','manual'].includes(state.cameraPreference))state.cameraPreference='auto';
 let renderer,scene,camera,controls,roomObject,rhythm,transition=null,shadows=[];
 const extraAssets=new Map(),manualAnchor=new THREE.Vector3();
 const position=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Vector3();
 function loading(message){state.ready=false;$('danceLoading').hidden=false;$('loadingMessage').textContent=message;$('retryDance').hidden=true;$('danceLoading').classList.remove('is-error');enableControls(false)}
 function failure(error){
  if(error.name==='NotAllowedError'){
   audio.pause();state.ready=!!(state.actors.length&&state.room&&state.song);$('danceLoading').hidden=true;enableControls(state.ready);updateTransport();$('danceState').textContent='点击播放，开启这支舞曲';rhythm?.transport();return
  }
  console.error(error);state.ready=false;audio.pause();$('danceLoading').hidden=false;$('loadingMessage').textContent=error.message||'舞厅暂时未能打开，请重试';$('retryDance').hidden=false;$('danceLoading').classList.add('is-error');enableControls(false)
 }
 function enableControls(enabled){
  for(const id of ['playDance','restartDance','nextDance','swapRoles','danceProgress','savedLooks','modeWatch','modeRhythm','cameraAuto','cameraManual','startRhythm','resumeRhythm'])$(id).disabled=!enabled;
  for(const button of document.querySelectorAll('#songList button,#sceneChoices button'))button.disabled=!enabled;
  $('nextDance').disabled=!enabled||state.mode==='rhythm';$('cameraAuto').disabled=!enabled||!state.cameraTrack
 }
 function ready(){if(!state.actors.length||!state.room||!state.song)return;state.ready=true;$('danceLoading').hidden=true;enableControls(true);updateTransport()}
 function timeLabel(seconds){const t=Math.floor(Math.max(0,seconds||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
 function updateTransport(){
  const playing=!audio.paused&&!audio.ended;$('playGlyph').textContent=playing?'Ⅱ':'▶';$('playDance').setAttribute('aria-label',playing?'暂停共舞':'开始共舞');
  $('danceState').textContent=playing?'舞曲流淌，两人同步起舞':audio.ended?'这一曲结束了，再跳一支吧':'点击播放，与舞伴再次相逢';
  if(state.mode==='rhythm')$('danceState').textContent=playing?'光环合拢时，点击音符 · F / J 也可击拍':audio.ended?'一曲落幕，你的成绩已经记下':'飞翔天际 · 一星 · 61 拍';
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
  setCameraMode('manual',{save:false});
  state.view=view;pose();pairTarget();controls.target.copy(target);
  manualAnchor.copy(target);camera.fov=39;camera.updateProjectionMatrix();
  camera.position.copy(target).add(view==='hall'?new THREE.Vector3(71,53,-87):new THREE.Vector3(29,17,-48));
  controls.update();$('viewDuet').setAttribute('aria-pressed',String(view==='duet'));$('viewHall').setAttribute('aria-pressed',String(view==='hall'))
 }
 function cameraUI(){
  const auto=state.cameraMode==='auto';$('cameraAuto').setAttribute('aria-pressed',String(auto));$('cameraManual').setAttribute('aria-pressed',String(!auto));
  $('cameraAuto').disabled=!state.ready||!state.cameraTrack;
  $('cameraAuto').title=state.cameraTrack?'跟随这支舞曲的原始镜头':'这支舞曲暂未接入原始运镜';
  $('viewHint').textContent=auto?'自动运镜 · 可随时切换自由视角':state.mode==='rhythm'?'空白处拖动视角 · 光环合拢时点击 · F / J 击拍':'拖动环绕 · 滚轮缩放 · 空格播放 / 暂停'
 }
 function setCameraMode(mode,{immediate=false,save=true}={}){
  if(!camera||!controls)return;
  const next=mode==='auto'&&state.cameraTrack?'auto':'manual',oldPosition=camera.position.clone(),oldRotation=camera.quaternion.clone();
  // Flush orbit damping before handing the camera to the track, without moving the view.
  controls.enableDamping=false;controls.update();controls.enableDamping=true;camera.position.copy(oldPosition);camera.quaternion.copy(oldRotation);
  if(save){state.cameraPreference=mode;ballroomSave('ballroom.camera',mode)}
  state.cameraMode=next;controls.enabled=next==='manual';transition=null;
  if(next==='auto'){
   if(!immediate)transition={time:performance.now(),position:oldPosition,quaternion:oldRotation,fov:camera.fov};
   applyCamera()
  }else if(state.actors.length){
   pairTarget();manualAnchor.copy(target);
   const forward=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion),distance=Math.max(8,Math.min(180,camera.position.distanceTo(target)));
   controls.target.copy(camera.position).addScaledVector(forward,distance);controls.update()
  }
  cameraUI()
 }
 function applyCamera(){
  if(state.cameraMode==='auto'&&state.cameraTrack&&state.room){
   const pose=BallroomCamera.sample(state.cameraTrack,audio.currentTime,state.room.origin,camera.aspect);
   if(transition){const f=Math.min(1,(performance.now()-transition.time)/650),ease=f*f*(3-2*f);camera.position.lerpVectors(transition.position,pose.position,ease);camera.quaternion.slerpQuaternions(transition.quaternion,pose.quaternion,ease);camera.fov=transition.fov+(pose.fov-transition.fov)*ease;if(f===1)transition=null}
   else{camera.position.copy(pose.position);camera.quaternion.copy(pose.quaternion);camera.fov=pose.fov}
   camera.updateProjectionMatrix()
  }else if(state.actors.length){pairTarget();delta.subVectors(target,manualAnchor);camera.position.add(delta);controls.target.add(delta);manualAnchor.copy(target);controls.update()}
 }
 function updateMode(){
  $('modeWatch').setAttribute('aria-pressed',String(state.mode==='watch'));$('modeRhythm').setAttribute('aria-pressed',String(state.mode==='rhythm'));
  rhythm.setActive(state.mode==='rhythm');ballroomSave('ballroom.mode',state.mode);
  if(state.mode==='rhythm'){$('songPanel').hidden=true;$('toggleSongs').setAttribute('aria-expanded','false');$('toggleSongs').querySelector('b').textContent='+';$('partnerPanel').classList.remove('mobile-open');$('togglePartners').setAttribute('aria-expanded','false')}
  updateTransport();cameraUI();enableControls(state.ready)
 }
 async function setMode(mode){
  if(!state.ready||mode===state.mode)return;
  audio.pause();state.mode=mode;
  if(mode==='rhythm')await selectSong(state.catalog.songs.find(song=>song.id==='101'));
  updateMode()
 }
 function loadExtra(url){
  if(!extraAssets.has(url))extraAssets.set(url,fetch(url).then(response=>{if(!response.ok)throw Error('舞会练习资源暂时无法读取');return response.json()}).catch(error=>{extraAssets.delete(url);throw error}));
  return extraAssets.get(url)
 }
 function initRenderer(){
  scene=new THREE.Scene();scene.background=new THREE.Color('#191923');
  camera=new THREE.PerspectiveCamera(39,innerWidth/innerHeight,.15,1600);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  $('ballroomStage').append(renderer.domElement);
  controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.09;controls.minDistance=8;controls.maxDistance=200;controls.maxPolarAngle=Math.PI*.58;controls.enablePan=false;controls.target.set(15,22,-15);
  scene.add(new THREE.HemisphereLight(0xfff4df,0x777a91,1.03));
  const key=new THREE.DirectionalLight(0xffe6c5,.8);key.position.set(45,100,-25);scene.add(key);
  const fill=new THREE.DirectionalLight(0xc5d5ff,.35);fill.position.set(-50,45,30);scene.add(fill);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,5,64,64,63);gradient.addColorStop(0,'rgba(22,14,12,.25)');gradient.addColorStop(1,'rgba(22,14,12,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  shadows=[0,1].map(()=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();failure(Error('画面暂时中断，请重新进入舞厅'))});
  renderer.setAnimationLoop(()=>{
   if(state.actors.length&&state.song){
    pose();applyCamera();rhythm?.tick();
    state.actors.forEach((actor,i)=>{actor.rig.get('bip001')[0].getWorldPosition(position);shadows[i].position.set(position.x,(state.room?.origin[1]||0)+.035,position.z)})
   }
   renderer.render(scene,camera)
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
  ballroomSave('ballroom.scene',room.id);frameView();setCameraMode(state.cameraPreference,{immediate:true,save:false});ready();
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
  if(song.id!=='101'&&state.mode==='rhythm'){state.mode='watch';updateMode()}
  const revision=++state.songRevision;audio.pause();loading('正在准备《'+song.title.split('：').pop()+'》的双人舞姿…');
  const [clips,chart,track]=await Promise.all([
   Promise.all(state.actors.map(actor=>ballroomClip(actor,actor.sex===state.leadSex?song.lead:song.follow))),
   song.id==='101'?loadExtra('ballroom/charts/waltz-1.json'):null,
   song.id==='101'?loadExtra('ballroom/tracks/waltz-1.json'):null
  ]);
  if(revision!==state.songRevision)return;
  state.actors.forEach((actor,i)=>{
   actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.root);actor.clip=clips[i];
   actor.action=actor.mixer.clipAction(clips[i]);actor.action.play()
  });
  state.song=song;state.cameraTrack=track;rhythm.load(chart);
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
  frameView();setCameraMode(state.cameraPreference,{immediate:true,save:false});updateTimeline();ready();updateMode();if(at>0&&state.mode==='rhythm')rhythm.seek();if(resume)await audio.play()
 }
 function showSongs(){
  const search=$('songSearch').value.trim().toLowerCase();$('songList').replaceChildren();
  const songs=state.catalog.songs.filter(song=>song.title.toLowerCase().includes(search));$('songCount').textContent=songs.length+' 支';
  for(const song of songs){
   const button=document.createElement('button');button.className='song-card';button.dataset.song=song.id;button.setAttribute('aria-label',song.title);button.setAttribute('aria-current',String(song.id===state.song?.id));
   const art=new Image();art.alt='';art.src=song.poster;art.loading='lazy';
   const copy=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');
   title.textContent=song.title.split('：').pop();meta.textContent=song.title.includes('：')?song.title.split('：')[0]+' · '+timeLabel(song.duration):timeLabel(song.duration)+' · 双人共舞';
   if(song.id==='101')meta.textContent+=' · 节奏试玩';
   copy.append(title,meta);button.append(art,copy);button.disabled=!state.ready;button.onclick=()=>selectSong(song,{resume:!audio.paused}).catch(failure);$('songList').append(button)
  }
  if(!songs.length){const p=document.createElement('p');p.className='no-songs';p.textContent='没有找到这支舞曲，试试其他名字。';$('songList').append(p)}
 }
 function restart(){audio.pause();audio.currentTime=0;rhythm.reset();pose();updateTimeline();transition=null}
 async function togglePlay(){if(!state.ready)return;if(audio.paused){if(audio.ended)restart();await audio.play()}else audio.pause()}
 function bindUI(){
  rhythm=createRhythmUI({audio,isReady:()=>state.ready,onStart:()=>togglePlay().catch(failure)});
  audio.volume=ballroomStored('ballroom.volume',.7);$('danceVolume').value=audio.volume;
  $('savedLooks').checked=ballroomStored('ballroom.savedLooks',true);
  $('playDance').onclick=()=>togglePlay().catch(failure);
  $('restartDance').onclick=restart;
  $('modeWatch').onclick=()=>setMode('watch').catch(failure);$('modeRhythm').onclick=()=>setMode('rhythm').catch(failure);
  $('cameraAuto').onclick=()=>setCameraMode('auto');$('cameraManual').onclick=()=>setCameraMode('manual');
  $('rhythmRetry').onclick=()=>{restart();togglePlay().catch(failure)};$('rhythmWatch').onclick=()=>setMode('watch').catch(failure);
  $('closeRhythmResult').onclick=()=>{$('rhythmResult').hidden=true};
  $('nextDance').onclick=()=>{const songs=state.catalog.songs;selectSong(songs[(songs.indexOf(state.song)+1)%songs.length],{resume:!audio.paused}).catch(failure)};
  $('swapRoles').onclick=()=>{const resume=!audio.paused,at=audio.currentTime;state.leadSex=state.leadSex==='male'?'female':'male';selectSong(state.song,{resume,at}).catch(failure)};
  $('savedLooks').onchange=()=>{const song=state.song;loadActors().then(()=>selectSong(song)).catch(failure)};
  $('danceProgress').oninput=()=>{audio.currentTime=+$('danceProgress').value;rhythm.seek();transition=null;pose();updateTimeline()};
  $('danceVolume').oninput=()=>{audio.volume=+$('danceVolume').value;ballroomSave('ballroom.volume',audio.volume)};
  for(const event of ['play','pause','ended'])audio.addEventListener(event,updateTransport);
  for(const event of ['timeupdate','durationchange','seeked'])audio.addEventListener(event,updateTimeline);
  audio.addEventListener('error',()=>{if(state.song)failure(Error('这支舞曲暂时无法播放，请检查网络后重新进入'))});
  audio.addEventListener('waiting',()=>{if(!audio.paused)$('danceState').textContent='正在等待音乐缓冲…'});
  audio.addEventListener('playing',updateTransport);
  $('songSearch').oninput=showSongs;
  $('toggleSongs').onclick=()=>{if(state.mode==='rhythm')audio.pause();$('songPanel').hidden=!$('songPanel').hidden;$('toggleSongs').setAttribute('aria-expanded',String(!$('songPanel').hidden));$('toggleSongs').querySelector('b').textContent=$('songPanel').hidden?'+':'−'};
  $('togglePartners').onclick=()=>{if(state.mode==='rhythm')audio.pause();const expanded=$('togglePartners').getAttribute('aria-expanded')!=='true';$('togglePartners').setAttribute('aria-expanded',String(expanded));$('partnerPanel').classList.toggle('mobile-open',expanded)};
  if(innerWidth<=960){$('songPanel').hidden=true;$('toggleSongs').setAttribute('aria-expanded','false');$('toggleSongs').querySelector('b').textContent='+'}
  $('viewDuet').onclick=()=>{setCameraMode('manual');frameView('duet')};$('viewHall').onclick=()=>{setCameraMode('manual');frameView('hall')};$('retryDance').onclick=()=>location.reload();
  window.addEventListener('keydown',event=>{if(event.code==='Space'&&!/INPUT|BUTTON|TEXTAREA|SELECT/.test(event.target.tagName)){event.preventDefault();togglePlay().catch(failure)}});
  window.addEventListener('pagehide',()=>audio.pause())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.pause()})
 }
 async function init(){
  initRenderer();bindUI();
  const response=await fetch('ballroom/catalog.json');if(!response.ok)throw Error('舞曲目录暂时无法读取');state.catalog=await response.json();showSongs();
  for(const room of state.catalog.scenes){const button=document.createElement('button');button.textContent=room.title;button.dataset.scene=room.id;button.setAttribute('aria-pressed','false');button.onclick=()=>setRoom(room).catch(failure);$('sceneChoices').append(button)}
  const room=state.catalog.scenes.find(room=>room.id===ballroomStored('ballroom.scene',''))||state.catalog.scenes[0];
  const song=state.catalog.songs.find(song=>song.id===(state.mode==='rhythm'?'101':ballroomStored('ballroom.song','')))||state.catalog.songs[0];
  await Promise.all([setRoom(room),loadActors()]);await selectSong(song);
  // Read-only inspection surface for verifying paired bones and the shared audio clock.
  window.ballroom={state,scene,camera,renderer,controls,audio,rhythm};
 }
 init().catch(failure)
})();
