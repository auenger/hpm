(() => {
 'use strict';
 const $=id=>document.getElementById(id),audio=$('danceAudio');
 const standalone=document.documentElement.hasAttribute('data-standalone');
 const chartsFor=song=>song?.charts ?? (song?.id==='101'?[{difficulty:1,count:61,path:'ballroom/charts/waltz-1.json'}]:[]);
 const state={get pairedLooks(){return this.lookMode!=='off'},actors:[],song:null,room:null,catalog:null,ready:false,leadSex:ballroomStored('ballroom.leadSex','male'),view:'duet',sceneRevision:0,songRevision:0,mode:ballroomStored('ballroom.mode',standalone?'rhythm':'watch'),cameraMode:'manual',cameraPreference:ballroomStored('ballroom.camera','auto'),cameraTrack:null};
 if(!['male','female'].includes(state.leadSex))state.leadSex='male';
 if(!['watch','rhythm'].includes(state.mode))state.mode='watch';
 if(!['auto','manual'].includes(state.cameraPreference))state.cameraPreference='auto';
 const params=new URLSearchParams(location.search);
 if(!standalone&&params.get('from')==='theater'){
  const back=document.querySelector('.ballroom-header .back');
  back.href='local/theater.html';back.setAttribute('aria-label','返回场景剧场');
  back.querySelector('span').textContent='场景剧场'
 }
 const showcase=params.get('showcase');
 const requestedSong=params.get('song');
 const showcaseLink=showcase==='waltz'||showcase==='gala';
 if(showcaseLink){state.mode='watch';state.cameraPreference='manual'}
 if(requestedSong&&!standalone)state.mode='watch';
 function pairedWardrobe(sex){
  const gender=sex==='male'?1:2;
  return ballroomClassicStyles.map(style=>{
   const dress=wearItems.find(item=>item.sex===gender&&item.s===3&&item.n===style[0]);
   const hair=wearItems.find(item=>item.id===style[gender]&&item.sex===gender&&item.s===1);
   if(!dress?.m||!hair?.m||!outfitBodies[dress.g])throw Error('套装资源不完整：'+style[0]);
   return {dress,hair}
  })
 }
 const preferredLooks=ballroomStored('ballroom.lookMode','off');
 state.lookMode=standalone||state.mode==='rhythm'?'off':showcase==='gala'?'gala':showcaseLink?'classic':
  ['classic','gala'].includes(preferredLooks)?preferredLooks:'off';
 let partners=null;
 let galaOrder=null,galaWardrobe=null;
 function resetGalaOrder(){
  const previous=ballroomStored('ballroom.galaOpening','');
  galaOrder=createGalaOrder(ballroomGalaStyles.length,ballroomGalaStyles.findIndex(style=>style.name===previous));
  ballroomSave('ballroom.galaOpening',ballroomGalaStyles[galaOrder(0)].name)
 }
 function galaLooks(sex){
  const items=new Map(wearItems.map(item=>[item.id,item]));
  return ballroomGalaStyles.map(style=>{
   const [dress,hair]=style[sex].map(id=>items.get(id));
   if(!dress?.m||!hair?.m||!outfitBodies[dress.g])throw Error('套装资源不完整：'+style.name);
   return {dress,hair}
  })
 }
 function prepareGalaPart(part){
  SceneLighting.mark(part);
  part.traverse(mesh=>{
   for(const material of [].concat(mesh.material||[])){
    if(material.map)renderer.initTexture(material.map)
   }
  })
 }
 function showGalaAt(time){
  const slot=Math.floor(time/state.lookInterval);
  return galaWardrobe.show(galaOrder(slot),galaOrder(slot+1))
 }
 const savedInterval=ballroomStored('ballroom.lookInterval',3);
 const linkInterval=showcaseLink?Number(params.get('interval')):0;
 state.lookInterval=Number.isSafeInteger(linkInterval)&&linkInterval>=1?linkInterval:
  Number.isSafeInteger(savedInterval)&&savedInterval>=1?savedInterval:3;
 let orbitTime=0,wardrobeNeedsWarmup=false;
 const orbitAxis=new THREE.Vector3(0,1,0);
 let lighting,renderer,scene,camera,controls,roomObject,rhythm,transition=null,shadows=[];
 const extraAssets=new Map(),manualAnchor=new THREE.Vector3();
 const position=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Vector3();
 function loading(message){state.ready=false;setImmersive(false);$('danceLoading').hidden=false;$('loadingMessage').textContent=message;$('retryDance').hidden=true;$('danceLoading').classList.remove('is-error');enableControls(false)}
 function failure(error){
  if(error.name==='NotAllowedError'){
   audio.pause();state.ready=!!(state.actors.length&&state.room&&state.song);$('danceLoading').hidden=true;enableControls(state.ready);updateTransport();$('danceState').textContent='点击播放，开启这支舞曲';rhythm?.transport();return
  }
  console.error(error);state.ready=false;setImmersive(false);audio.pause();$('danceLoading').hidden=false;$('loadingMessage').textContent=error.message||'舞厅暂时未能打开，请重试';$('retryDance').hidden=false;$('danceLoading').classList.add('is-error');enableControls(false)
 }
 function enableControls(enabled){
  for(const id of ['playDance','restartDance','nextDance','swapRoles','danceProgress','savedLooks','modeWatch','modeRhythm','cameraAuto','cameraManual','startRhythm','resumeRhythm'])$(id).disabled=!enabled;
  for(const button of document.querySelectorAll('#songList button,#sceneChoices button'))button.disabled=!enabled;
  $('nextDance').disabled=!enabled||state.mode==='rhythm';$('cameraAuto').disabled=!enabled||!state.cameraTrack;
  $('toggleImmersive').disabled=!enabled;
  $('openScenePicker').disabled=!enabled;
  if(standalone)partners?.setEnabled(enabled);
  else $('lookMode').disabled=!enabled||state.mode!=='watch';
  $('lookInterval').disabled=!enabled;
  $('lookIntervalLabel').hidden=!(partners?.automatic||state.pairedLooks);
 }
 function setImmersive(value){
  if(value&&!state.ready)return;
  state.immersive=Boolean(value);if(state.immersive&&$('scenePicker').open)$('scenePicker').close();document.body.classList.toggle('immersive-mode',state.immersive);
  const button=$('toggleImmersive');button.setAttribute('aria-pressed',String(state.immersive));
  const title=state.immersive?'恢复舞会界面':'隐藏舞会界面';button.setAttribute('aria-label',title);button.title=title+(state.immersive?'（H / Esc）':'（H）');
  button.querySelector('span').textContent=state.immersive?'恢复界面':'隐藏界面';
  if(state.immersive&&document.activeElement!==button&&document.activeElement instanceof HTMLElement)document.activeElement.blur();
 }
 function ready(){
  if(!state.actors.length||!state.room||!state.song)return;
  if(wardrobeNeedsWarmup){
   // Upload all looks with the actual stage lights before revealing the dance floor.
   for(let i=0;i<ballroomClassicStyles.length;i++){
    for(const actor of state.actors)actor.setLook(i);
    renderer.render(scene,camera)
   }
   pose();renderer.render(scene,camera);wardrobeNeedsWarmup=false
  }
  state.ready=true;$('danceLoading').hidden=true;enableControls(true);updateTransport()
 }
 function timeLabel(seconds){const t=Math.floor(Math.max(0,seconds||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
 function updateTransport(){
  const playing=!audio.paused&&!audio.ended;$('playGlyph').textContent=playing?'Ⅱ':'▶';$('playDance').setAttribute('aria-label',playing?'暂停共舞':'开始共舞');
  $('danceState').textContent=playing?'舞曲流淌，两人同步起舞':audio.ended?'这一曲结束了，再跳一支吧':'点击播放，与舞伴再次相逢';
  if(state.mode==='rhythm')$('danceState').textContent=playing?'光环合拢时，点击音符 · F / J 也可击拍':audio.ended?'一曲落幕，你的成绩已经记下':(state.chart?state.chart.difficulty+' 星 · '+state.chart.notes.length+' 拍':'正在准备谱面');
 }
 const musicTime=()=>rhythm?.musicTime??audio.currentTime;
 function updateTimeline(){
  const duration=Number.isFinite(audio.duration)?audio.duration:state.song?.duration||0;
  $('duration').textContent=timeLabel(duration);$('elapsed').textContent=timeLabel(musicTime());
  $('danceProgress').max=duration||100;$('danceProgress').value=musicTime();
  $('danceProgress').setAttribute('aria-valuetext',timeLabel(musicTime())+' / '+timeLabel(duration))
 }
 function pose(time=musicTime()){
  partners?.pose(time);
  if(galaWardrobe)showGalaAt(time);
  else if(state.lookMode==='classic'){const index=Math.floor(time/state.lookInterval)%ballroomClassicStyles.length;for(const actor of state.actors)actor.setLook(index)}
  if(state.song?.arrangement){
   const frame=BallroomTiming.arrangedTime(time,state.song.arrangement);
   for(const actor of state.actors){
    if(!actor.blendAction)continue;
    actor.action.time=frame.time;actor.blendAction.time=frame.previous;
    actor.action.setEffectiveWeight(1-frame.blend);actor.blendAction.setEffectiveWeight(frame.blend);
    actor.mixer.update(0)
   }
  }else BallroomTiming.applyPairTime(state.actors,time,state.song?.offset||0);
  state.actors.forEach(actor=>actor.root.updateMatrixWorld(true))}
 function pairTarget(){target.set(0,0,0);for(const actor of state.actors){actor.rig.get('bip001')[0].getWorldPosition(position);target.add(position)}return target.multiplyScalar(1/state.actors.length).addScaledVector(orbitAxis,state.pairedLooks ? 0.5 : 2)}
 function frameView(view=state.view){
  if(!state.actors.length)return;
  setCameraMode('manual',{save:false});
  state.view=view;pose();pairTarget();controls.target.copy(target);if(state.room?.layout==='architectural-hall'&&view==='hall')controls.target.y+=16;
  orbitTime=audio.currentTime;manualAnchor.copy(target);camera.fov=state.room?.layout==='architectural-hall'&&view==='hall'?61:39;camera.updateProjectionMatrix();
  const hallOffset=state.room?.hallOffset?new THREE.Vector3().fromArray(state.room.hallOffset):state.room?.layout==='architectural-hall'?new THREE.Vector3(18,29,-112):state.room?.id==='wuhui_01'?new THREE.Vector3(36,29,-60):state.room?.layout==='decorated-pavilion'?new THREE.Vector3(49,38,-68):new THREE.Vector3(71,53,-87);
  camera.position.copy(target).add(view==='hall'?hallOffset:state.room?.duetOffset?new THREE.Vector3().fromArray(state.room.duetOffset):state.pairedLooks?new THREE.Vector3(9,4,38):new THREE.Vector3(29,17,-48));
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
 function applyCamera(time=musicTime()){
  if(state.cameraMode==='auto'&&state.cameraTrack&&state.room){
   const frame=state.song?.arrangement&&BallroomTiming.arrangedTime(time,state.song.arrangement);
   const pose=BallroomCamera.sample(state.cameraTrack,frame?frame.time:time,state.room.origin,camera.aspect);
   if(frame?.blend){
    const previous=BallroomCamera.sample(state.cameraTrack,frame.previous,state.room.origin,camera.aspect);
    pose.position.lerp(previous.position,frame.blend);pose.quaternion.slerp(previous.quaternion,frame.blend)
   }
   if(transition){const f=Math.min(1,(performance.now()-transition.time)/650),ease=f*f*(3-2*f);camera.position.lerpVectors(transition.position,pose.position,ease);camera.quaternion.slerpQuaternions(transition.quaternion,pose.quaternion,ease);camera.fov=transition.fov+(pose.fov-transition.fov)*ease;if(f===1)transition=null}
   else{camera.position.copy(pose.position);camera.quaternion.copy(pose.quaternion);camera.fov=pose.fov}
   camera.updateProjectionMatrix()
  }else if(state.actors.length){pairTarget();delta.subVectors(target,manualAnchor);camera.position.add(delta);controls.target.add(delta);manualAnchor.copy(target);
   if(state.pairedLooks){camera.position.sub(controls.target).applyAxisAngle(orbitAxis,(time-orbitTime)*.068).add(controls.target)}
   controls.update()}
  orbitTime=time
 }
 function updateMode(){
  $('modeWatch').setAttribute('aria-pressed',String(state.mode==='watch'));$('modeRhythm').setAttribute('aria-pressed',String(state.mode==='rhythm'));
  rhythm.setActive(state.mode==='rhythm');ballroomSave('ballroom.mode',state.mode);
  if(state.mode==='rhythm'){setImmersive(false);$('songPanel').hidden=true;$('toggleSongs').setAttribute('aria-expanded','false');$('toggleSongs').querySelector('b').textContent='+';$('partnerPanel').classList.remove('mobile-open');$('togglePartners').setAttribute('aria-expanded','false')}
  updateTransport();cameraUI();enableControls(state.ready)
 }
 async function setMode(mode){
  if(!state.ready||mode===state.mode)return;
  audio.pause();state.mode=mode;
  if(mode==='rhythm'&&state.pairedLooks){state.lookMode='off';$('lookMode').value='off';await loadActors()}
  if(mode==='rhythm')await selectSong(chartsFor(state.song).length?state.song:state.catalog.songs.find(song=>chartsFor(song).length));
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
  lighting=SceneLighting.create(scene,renderer);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,5,64,64,63);gradient.addColorStop(0,'rgba(22,14,12,.25)');gradient.addColorStop(1,'rgba(22,14,12,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  shadows=[0,1].map(()=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();failure(Error('画面暂时中断，请重新进入舞厅'))});
  let lastEffectsFrame=performance.now();renderer.setAnimationLoop(()=>{
   const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-lastEffectsFrame)/1000));lastEffectsFrame=now;
   renderFrame(musicTime(),dt)
  })
 }
 // Dance clips animate bip001, while the actor root stays at the room origin.
 // Follow the projected hips so floor effects stay level through turns and lifts.
 const fxAnchor=new THREE.Vector3();
 function updateDressEffects(actor,time,dt){
  const fx=actor.effects;
  if(!fx?.visible){actor.lastFx=null;return}
  actor.root.worldToLocal(fxAnchor.copy(position));fxAnchor.y=0;
  const elapsed=time-actor.fxTime;
  const continuous=actor.lastFx===fx&&elapsed>=0&&elapsed<.5;
  if(!continuous)OutfitFX.restart(fx);
  const moving=continuous&&elapsed>0&&fx.position.distanceToSquared(fxAnchor)>(elapsed*.6)**2;
  fx.position.copy(fxAnchor);
  actor.lastFx=fx;actor.fxTime=time;
  OutfitFX.step(fx,dt,moving)
 }
 function renderFrame(time,dt){
   if(state.actors.length&&state.song){
    pose(time);applyCamera(time);rhythm?.tick();
    state.actors.forEach((actor,i)=>{
     actor.rig.get('bip001')[0].getWorldPosition(position);
     updateDressEffects(actor,time,dt);
     shadows[i].position.set(position.x,(state.room?.origin[1]||0)+.035,position.z)
    })
   }
   if(shadows.length)roomObject?.userData.updateDanceFloor?.(time,shadows[0].position,shadows[1].position);
   if(roomObject?.userData.cameraBounds){LocalArchitecture.constrainCamera(camera.position,roomObject.userData.cameraBounds);if(state.cameraMode==='manual')camera.lookAt(controls.target)}
   renderer.render(scene,camera)
 }
 async function setRoom(room){
  const revision=++state.sceneRevision;const wasPlaying=!audio.paused;audio.pause();loading('正在打开'+room.title+'…');
  const model=await LocalDanceStages.load(room);
  if(revision!==state.sceneRevision){disposeBallroomObject(model);return}
  disposeBallroomObject(roomObject);roomObject=model;scene.add(roomObject);state.room=room;lighting.configure(room,model,65);
  scene.fog=room.haze?new THREE.FogExp2(room.haze.color,room.haze.density):null;
  scene.background.set(room.background||(room.id==='wuhui_xingkong'?'#141b35':'#261c16'));
  controls.maxDistance=room.layout==='architectural-hall'?132:room.id==='wuhui_01'?85:200;
  $('currentSceneName').textContent=room.title;
  if($('tourCurrentScene'))$('tourCurrentScene').href='scene-tour.html?scene='+encodeURIComponent(room.id);
  for(const actor of state.actors){actor.root.position.fromArray(room.origin);actor.lastFx=null}
  for(const button of $('sceneChoices').children)button.setAttribute('aria-pressed',String(button.dataset.scene===room.id));
  ballroomSave('ballroom.scene',room.id);frameView();setCameraMode(state.cameraPreference,{immediate:true,save:false});ready();
  if(wasPlaying&&state.ready)audio.play().catch(failure)
 }
 function danceClip(actor,index,song){
  const leads=standalone?index===0:actor.sex===state.leadSex;
  return ballroomClip(actor,leads?song.lead:song.follow)
 }
 function dressEffectsEnabled(){
  return standalone?$('showOutfitEffects').checked:!$('hideOutfitEffects').checked
 }
 function installActor(actor){
  actor.setEffectsEnabled(dressEffectsEnabled());
  SceneLighting.mark(actor.root);scene.add(actor.root);if(state.room)actor.root.position.fromArray(state.room.origin)
 }
 async function reloadPartner(index){
  const resume=!audio.paused,at=musicTime();audio.pause();loading('正在准备舞伴…');
  const indices=index===undefined?[0,1]:[index];
  const results=await Promise.allSettled(indices.map(async i=>{
   const actor=await partners.load(i,at);
   try{const clip=await danceClip(actor,i,state.song);return {actor,clip,i}}
   catch(error){actor.dispose();throw error}
  }));
  const failed=results.find(r=>r.status==='rejected');
  if(failed){for(const r of results)if(r.status==='fulfilled')r.value.actor.dispose();throw failed.reason}
  for(const {value:{actor,clip,i}} of results){
   state.actors[i].dispose();state.actors[i]=actor;actor.clip=clip;installActor(actor)
  }
  bindDanceClips(state.actors.map(actor=>actor.clip));pose(at);frameView();
  setCameraMode(state.cameraPreference,{immediate:true,save:false});ready();
  if(resume)await audio.play()
 }
 async function loadActors(){
  loading(state.lookMode==='gala'?'正在准备华丽礼服…':state.pairedLooks?'正在准备七套男女舞装…':'巫师们正在换上舞会装扮…');audio.pause();
  galaWardrobe?.close();galaWardrobe=null;
  const random=state.lookMode==='gala';
  if(random&&!galaOrder)resetGalaOrder();
  const firstLook=random?galaOrder(Math.floor(audio.currentTime/state.lookInterval)):0;
  // Both independent rigs must be ready before either appears on the dance floor.
  const results=await Promise.allSettled(['male','female'].map((sex,i)=>standalone?partners.load(i,musicTime()):createBallroomAvatar(sex,$('savedLooks').checked,{
   looks:random?galaLooks(sex):state.pairedLooks?pairedWardrobe(sex):null,firstLook,streamLooks:random,preparePart:random?prepareGalaPart:null
  })));
  const failed=results.find(result=>result.status==='rejected');
  if(failed){results.forEach(result=>{if(result.status==='fulfilled')result.value.dispose()});throw failed.reason}
  state.actors.forEach(actor=>actor.dispose());state.actors=results.map(result=>result.value);
  state.actors.forEach(installActor);
  if(random){
   galaWardrobe=createGalaWardrobe(state.actors,failure);
   await showGalaAt(audio.currentTime)
  }
  wardrobeNeedsWarmup=state.lookMode==='classic';
  ballroomSave('ballroom.savedLooks',$('savedLooks').checked)
 }
 async function loadCameraTrack(song){
  if(song.id==='101')return loadExtra('ballroom/tracks/waltz-1.json');
  const path=song.source.camera?.[0];if(!path)return null;
  const response=await fetch('originals/'+path);
  if(!response.ok)throw Error('舞曲镜头读取失败 · '+song.title);
  return BallroomCamera.decodeNative(await response.arrayBuffer(),song)
 }
 function bindDanceClips(clips,arrangement=state.song?.arrangement){
  state.actors.forEach((actor,i)=>{
   actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.root);actor.clip=clips[i];
   actor.action=actor.mixer.clipAction(clips[i]);actor.action.play();actor.blendAction=null;
   if(arrangement){
    const clip=clips[i],outgoing=new THREE.AnimationClip(clip.name+'-outgoing',clip.duration,clip.tracks);
    actor.blendAction=actor.mixer.clipAction(outgoing).setEffectiveWeight(0).play();
    actor.action.paused=true;actor.blendAction.paused=true
   }
  });
 }
 async function selectSong(song,{resume=false,at=0,keepOrder=false,difficulty}={}){
  if(!state.actors.length)return;
  const charts=chartsFor(song);
  const selected=charts.find(c=>c.difficulty===(difficulty??ballroomStored('ballroom.level.'+song.id,1)))||charts[0];
  if(!selected&&state.mode==='rhythm'){state.mode='watch';updateMode()}
  const hadSong=!!state.song,revision=++state.songRevision;audio.pause();loading('正在准备《'+song.title.split('：').pop()+'》的双人舞姿…');
  const [clips,sourceChart,track]=await Promise.all([
   Promise.all(state.actors.map((actor,i)=>danceClip(actor,i,song))),
   selected?loadExtra(selected.path):null,
   loadCameraTrack(song).catch(error=>{console.warn(error);return null})
  ]);
  if(revision!==state.songRevision)return;
  bindDanceClips(clips,song.arrangement||null);
  const chart=standalone&&sourceChart?{...sourceChart,earlyPerfect:.5,earlyGreat:1.1}:sourceChart;
  state.song=song;state.cameraTrack=track;state.chart=chart;rhythm.load(chart);
  if(standalone && chart){
   const label=song.title+' · '+chart.difficulty+' 星';
   document.querySelector('.rhythm-hud>div:nth-child(3) small').textContent=label;
   document.querySelector('#rhythmIntro .eyebrow').textContent=label;
   document.querySelector('#rhythmResult .eyebrow').textContent=label+' · 个人成绩';
   $('gestureHint').textContent=chart.notes.some(note=>note.type!==1)?' 蓝色滑键按住起点，沿线划过各点即可得分。长按键保持至末拍。':'';
   $('chartCount').textContent=chart.notes.length;
   $('chartDifficulty').replaceChildren(...charts.map(c=>new Option(c.difficulty+' 星 · '+c.count+' 拍',c.difficulty)));
   $('chartDifficulty').value=chart.difficulty;
   ballroomSave('ballroom.level.'+song.id,chart.difficulty)
  }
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
  audio.currentTime=Math.min(at,Math.max(0,audio.duration-.001));
  if(galaWardrobe){
   if(!keepOrder&&hadSong)resetGalaOrder();
   await showGalaAt(audio.currentTime);
   if(revision!==state.songRevision)return
  }
  pose();
  $('playingTitle').textContent=song.title;$('playingArt').src=song.poster;
  if(!standalone){$('leadName').textContent=state.leadSex==='male'?'男巫师':'女巫师';$('followName').textContent=state.leadSex==='male'?'女巫师':'男巫师'}
  ballroomSave('ballroom.song',song.id);ballroomSave('ballroom.leadSex',state.leadSex);
  for(const button of $('songList').querySelectorAll('button'))button.setAttribute('aria-current',String(button.dataset.song===song.id));
  frameView();setCameraMode(state.cameraPreference,{immediate:true,save:false});updateTimeline();ready();updateMode();if(at>0&&state.mode==='rhythm')rhythm.seek();if(resume)await audio.play()
 }
 function showSongs(){
  const search=$('songSearch').value.trim().toLowerCase();$('songList').replaceChildren();
  const songs=state.catalog.songs.filter(song=>[song.title,song.subtitle].join(' ').toLowerCase().includes(search));$('songCount').textContent=songs.length+' 支';
  for(const song of songs){
   const button=document.createElement('button');button.className='song-card';button.dataset.song=song.id;button.setAttribute('aria-label',song.title);button.setAttribute('aria-current',String(song.id===state.song?.id));
   const art=new Image();art.alt='';art.loading='lazy';if(!standalone||!$('songPanel').hidden)art.src=song.poster;
   const copy=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');
   title.textContent=song.title.split('：').pop();meta.textContent=song.title.includes('：')?song.title.split('：')[0]+' · '+timeLabel(song.duration):timeLabel(song.duration)+' · 双人共舞';
   if(chartsFor(song).length)meta.textContent+=' · 节奏试玩';
   if(song.subtitle)meta.textContent=song.subtitle+' · '+timeLabel(song.duration)+(standalone&&!chartsFor(song).length?' · 欣赏':'');
   copy.append(title,meta);button.append(art,copy);button.disabled=!state.ready;button.onclick=()=>selectSong(song,{resume:!audio.paused}).catch(failure);$('songList').append(button)
  }
  if(!songs.length){const p=document.createElement('p');p.className='no-songs';p.textContent='没有找到这支舞曲，试试其他名字。';$('songList').append(p)}
 }
 async function restart(){
  audio.pause();audio.currentTime=0;rhythm.reset();transition=null;
  if(galaWardrobe){
   loading('正在准备新一轮礼服…');resetGalaOrder();await showGalaAt(0);ready()
  }
  pose();updateTimeline()
 }
 async function togglePlay(){if(!state.ready)return;if(audio.paused){if(audio.ended)await restart();await audio.play()}else audio.pause()}
 function bindUI(){
  rhythm=createRhythmUI({audio,onHit:standalone?createDanceHitSounds($('hitSounds')):undefined,isReady:()=>state.ready,onStart:()=>togglePlay().catch(failure)});
  audio.volume=ballroomStored('ballroom.volume',.7);$('danceVolume').value=audio.volume;
  $('savedLooks').checked=ballroomStored('ballroom.savedLooks',true);
  const fxToggle=$(standalone?'showOutfitEffects':'hideOutfitEffects');
  const fxKey=standalone?'ballroom.showDressEffects':'ballroom.hideOutfitEffects';
  fxToggle.checked=standalone?ballroomStored(fxKey,true):
   (showcaseLink&&params.get('outfitFx')==='off')||ballroomStored(fxKey,false);
  fxToggle.onchange=()=>{
   for(const actor of state.actors){actor.setEffectsEnabled(dressEffectsEnabled());actor.lastFx=null}
   ballroomSave(fxKey,fxToggle.checked)
  };
  $('playDance').onclick=()=>togglePlay().catch(failure);
  $('restartDance').onclick=()=>restart().catch(failure);
  $('modeWatch').onclick=()=>setMode('watch').catch(failure);$('modeRhythm').onclick=()=>setMode('rhythm').catch(failure);
  $('toggleImmersive').onclick=event=>{setImmersive(!state.immersive);if(event.detail>0&&state.immersive)event.currentTarget.blur()};
  $('openScenePicker').onclick=()=>{if(state.mode==='rhythm')audio.pause();$('scenePickerSearch').value='';filterScenes();$('scenePicker').showModal();
   for(const img of $('sceneChoices').querySelectorAll('img:not([src])'))img.src=img.dataset.preview};$('closeScenePicker').onclick=()=>$('scenePicker').close();
  $('scenePickerSearch').oninput=filterScenes;
  $('scenePicker').onclick=event=>{if(event.target===$('scenePicker'))$('scenePicker').close()};
  $('cameraAuto').onclick=()=>setCameraMode('auto');$('cameraManual').onclick=()=>setCameraMode('manual');
  $('rhythmRetry').onclick=()=>{restart();togglePlay().catch(failure)};$('rhythmWatch').onclick=()=>setMode('watch').catch(failure);
  $('closeRhythmResult').onclick=()=>{$('rhythmResult').hidden=true};
  $('nextDance').onclick=()=>{const songs=state.catalog.songs;selectSong(songs[(songs.indexOf(state.song)+1)%songs.length],{resume:!audio.paused}).catch(failure)};
  $('swapRoles').onclick=()=>{if(standalone){partners.swap();reloadPartner().catch(failure);return}const resume=!audio.paused,at=musicTime();state.leadSex=state.leadSex==='male'?'female':'male';selectSong(state.song,{resume,at,keepOrder:true}).catch(failure)};
  const reloadLooks=async()=>{
   const resume=!audio.paused,clips=state.actors.map(actor=>actor.clip);
   await loadActors();
   bindDanceClips(clips);frameView();setCameraMode(state.cameraPreference,{immediate:true,save:false});ready();
   if(resume)await audio.play()
  };
  if(standalone){
   partners=createDancePartners({leadSex:state.leadSex,interval:()=>state.lookInterval,classicLooks:pairedWardrobe,
    galaLooks,preparePart:prepareGalaPart,reload:reloadPartner,onError:failure})
  }else{
   $('savedLooks').onchange=()=>reloadLooks().catch(failure);
   $('lookMode').value=state.lookMode;
   $('lookMode').onchange=()=>{
    state.lookMode=$('lookMode').value;ballroomSave('ballroom.lookMode',state.lookMode);
    if(state.lookMode==='gala')resetGalaOrder();
    if(state.pairedLooks)setCameraMode('manual');
    reloadLooks().catch(failure)
   }
  }
  $('lookInterval').value=String(state.lookInterval);
  $('lookInterval').onchange=()=>{
   const seconds=$('lookInterval').valueAsNumber;
   if(Number.isSafeInteger(seconds)&&seconds>=1){state.lookInterval=seconds;ballroomSave('ballroom.lookInterval',seconds);pose()}
   $('lookInterval').value=String(state.lookInterval)
  };
  $('danceProgress').oninput=()=>{audio.currentTime=+$('danceProgress').value;rhythm.seek();transition=null;pose();updateTimeline()};
  $('danceVolume').oninput=()=>{audio.volume=+$('danceVolume').value;ballroomSave('ballroom.volume',audio.volume)};
  for(const event of ['play','pause','ended'])audio.addEventListener(event,updateTransport);
  for(const event of ['timeupdate','durationchange','seeked'])audio.addEventListener(event,updateTimeline);
  audio.addEventListener('error',()=>{if(state.song)failure(Error('这支舞曲暂时无法播放，请检查网络后重新进入'))});
  audio.addEventListener('waiting',()=>{if(!audio.paused)$('danceState').textContent='正在等待音乐缓冲…'});
  audio.addEventListener('playing',updateTransport);
  if(standalone)$('chartDifficulty').onchange=event=>selectSong(state.song,{difficulty:Number(event.target.value)}).catch(failure);
  $('songSearch').oninput=showSongs;
  if(standalone){
   function panel(name){
    if(name&&state.mode==='rhythm')audio.pause();
    const songs=name==='songs',settings=name==='settings';
    $('songPanel').hidden=!songs;
    $('toggleSongs').setAttribute('aria-expanded',String(songs));
    $('toggleSongs').querySelector('b').textContent=songs?'−':'+';
    $('togglePartners').setAttribute('aria-expanded',String(settings));
    $('partnerPanel').classList.toggle('mobile-open',settings);
    if(songs&&state.catalog)showSongs();
    if(settings)partners.prepareWardrobe().catch(failure)
   }
   $('toggleSongs').onclick=()=>panel($('songPanel').hidden?'songs':null);
   $('togglePartners').onclick=()=>panel($('partnerPanel').classList.contains('mobile-open')?null:'settings');
   $('ballroomStage').addEventListener('pointerdown',()=>panel(null));
   audio.addEventListener('play',()=>{if(state.mode==='rhythm')panel(null)});
   window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('scenePicker').open)panel(null)})
  }else{
   $('toggleSongs').onclick=()=>{if(state.mode==='rhythm')audio.pause();$('songPanel').hidden=!$('songPanel').hidden;$('toggleSongs').setAttribute('aria-expanded',String(!$('songPanel').hidden));$('toggleSongs').querySelector('b').textContent=$('songPanel').hidden?'+':'−'};
   $('togglePartners').onclick=()=>{if(state.mode==='rhythm')audio.pause();const expanded=$('togglePartners').getAttribute('aria-expanded')!=='true';$('togglePartners').setAttribute('aria-expanded',String(expanded));$('partnerPanel').classList.toggle('mobile-open',expanded)};
  }
  if(innerWidth<=960){$('songPanel').hidden=true;$('toggleSongs').setAttribute('aria-expanded','false');$('toggleSongs').querySelector('b').textContent='+'}
  $('viewDuet').onclick=()=>{setCameraMode('manual');frameView('duet')};$('viewHall').onclick=()=>{setCameraMode('manual');frameView('hall')};$('retryDance').onclick=()=>location.reload();
  window.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&state.immersive){event.preventDefault();setImmersive(false);return}
   if(!/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)&&event.key.toLowerCase()==='h'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.repeat){event.preventDefault();setImmersive(!state.immersive);return}
   if(event.code==='Space'&&!/INPUT|BUTTON|TEXTAREA|SELECT/.test(event.target.tagName)){event.preventDefault();togglePlay().catch(failure)}
  });
  window.addEventListener('pagehide',()=>audio.pause())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.pause()})
 }
 function filterScenes(){const query=$('scenePickerSearch').value.trim().toLowerCase();let count=0;for(const button of $('sceneChoices').children){button.hidden=!(button.dataset.search||'').includes(query);if(!button.hidden)count++}$('scenePickerCount').textContent=count+' 处舞池'}
 async function init(){
  initRenderer();bindUI();
  const [response,venues]=await Promise.all([fetch('ballroom/catalog.json'),fetch('local/ballroom-venues.json')]);if(!response.ok)throw Error('舞曲目录暂时无法读取');state.catalog=await response.json();if(venues.ok)state.catalog.scenes.push(...await venues.json());showSongs();
  for(const room of state.catalog.scenes){const button=document.createElement('button'),image=new Image(),text=document.createElement('span'),title=document.createElement('strong'),description=document.createElement('small');button.type='button';button.className='venue-card';button.dataset.scene=room.id;button.dataset.search=[room.title,room.category,room.sourceFolder,room.description].join(' ').toLowerCase();button.setAttribute('aria-pressed','false');image.alt='';image.loading='lazy';image.dataset.preview=room.preview||'local/venue-previews/'+room.id+'.webp';image.onerror=()=>{image.onerror=null;image.src='ballroom/preview.webp'};title.textContent=room.title;description.textContent=[room.category,room.description||'现有三维舞厅 · 原有音乐和编舞'].filter(Boolean).join(' · ');text.append(title,description);button.append(image,text);button.onclick=()=>{$('scenePicker').close();if(room.id!==state.room?.id)setRoom(room).catch(failure)};$('sceneChoices').append(button)}
  const requested=new URLSearchParams(location.search).get('scene')||ballroomStored('ballroom.scene','');
  const room=state.catalog.scenes.find(room=>room.id===requested)||state.catalog.scenes[0];
  const song=state.catalog.songs.find(song=>song.id===requestedSong)||state.catalog.songs.find(song=>song.id===(state.mode==='rhythm'?'101':showcaseLink?'401':ballroomStored('ballroom.song','')))||state.catalog.songs[0];
  // Start only this pair's clips alongside the room and rigs. ballroomClip
  // consumes the same promises from the motion bundle cache.
  const clips=standalone?partners.sexes.map((sex,i)=>loadMotionResource(playerMotionCatalog.keys[sex][i?song.follow:song.lead])):[];
  await Promise.all([setRoom(room),loadActors(),...clips]);await selectSong(song);
  // The offline capture uses the same pose, wardrobe and camera pass as live playback.
  window.ballroom={state,scene,camera,renderer,controls,audio,rhythm,renderFrame};
  audio.addEventListener('play',()=>{if(state.pairedLooks)setImmersive(true)});
 }
 init().catch(failure)
})();
