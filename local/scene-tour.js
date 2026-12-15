(() => {
 const T=THREE,$=id=>document.getElementById(id),stage=$('tourStage');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.15,1100),renderer=new T.WebGLRenderer({antialias:true});
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;stage.append(renderer.domElement);
 const controls=new T.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.enablePan=false;controls.minDistance=10;controls.maxDistance=180;controls.maxPolarAngle=Math.PI*.51;
 const lighting=SceneLighting.create(scene,renderer);
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,5,64,64,63);gradient.addColorStop(0,'rgba(12,15,14,.36)');gradient.addColorStop(1,'rgba(12,15,14,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const shadow=new T.Mesh(new T.PlaneGeometry(9,9),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.visible=false;scene.add(shadow);
 const state={ready:false,actor:null,room:null,rooms:[],action:null,actionLoop:true,actions:{},revision:0,route:[],routeTitle:''};let model,goal=null,pointer=null,last=performance.now(),lastMap=0,travelLink=null;const keys=new Set();
 const origin=new T.Vector3(),position=new T.Vector3(),next=new T.Vector3(),delta=new T.Vector3(),direction=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3();const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0),hit=new T.Vector3();
 const radii={wuhui_01:34,wuhui_xingkong:34,'arena-dance':58,'moonlit-courtyard':72};
 const isWorld=()=>model?.userData.originalWorld===true;
 function spellPointValid(p){
  if(!model||!state.room)return false;
  if(isWorld())return LocalExploration.walkable(p,model.userData);
  const data=model.userData,b=data.walkBounds;
  if(b){if(p.x-origin.x<b.minX||p.x-origin.x>b.maxX||p.z-origin.z<b.minZ||p.z-origin.z>b.maxZ)return false}
  else if(Math.hypot(p.x-origin.x,p.z-origin.z)>(state.room.roamRadius||radii[state.room.id]||35))return false;
  return !(data.walkObstacles||[]).some(o=>Math.hypot(p.x-origin.x-o.x,p.z-origin.z-o.z)<o.radius)
 }
 const magic=new TourMagic({scene,actor:()=>state.actor,position:()=>position,ground:()=>origin.y,valid:spellPointValid,
  announce:text=>{$('tourMagicStatus').textContent=text},
  beginCast:card=>{keys.clear();clearRoute();play(card.action,false,card.castTime);if(isWorld())$('tourRouteState').textContent='施法 · 暂停移动'},
  onChange:()=>syncMagicUI()});
 function syncMagicUI(){
  $('tourWand').disabled=!state.ready||!state.actor?.wand;$('tourWand').setAttribute('aria-pressed',String(magic.equipped));$('tourWand').textContent=magic.equipped?'收起魔杖 · Q':'拔出魔杖 · Q';
  $('tourMagicDock').hidden=!magic.equipped;$('tourMoveMode').setAttribute('aria-pressed',String(!magic.selected));
  $('tourCast').disabled=!state.ready||!magic.ready||!magic.selected||Boolean(magic.casting);$('tourMoveMode').disabled=Boolean(magic.casting);
  if(magic.cards.length&&$('tourSpells').children.length!==magic.cards.length){
   $('tourSpells').replaceChildren(...magic.cards.map((card,i)=>{
    const b=document.createElement('button');b.type='button';b.className='tour-spell';b.dataset.spell=card.id;b.style.setProperty('--spell-color',card.color);b.setAttribute('aria-label',card.name+'，快捷键 '+(i+1));const img=new Image();img.src=card.art;img.alt='';const name=document.createElement('span');name.textContent=card.name;const key=document.createElement('kbd');key.textContent=i+1;b.append(img,name,key);b.onclick=()=>{magic.select(card.id);b.blur()};return b
   }))
  }
  for(const b of $('tourSpells').children){b.setAttribute('aria-pressed',String(b.dataset.spell===magic.selected));b.disabled=!magic.ready||Boolean(magic.casting)}
  if(!magic.casting&&$('tourRouteState').textContent==='施法 · 暂停移动')$('tourRouteState').textContent='选择地点或点击地面';
  $('tourInputHint').textContent=magic.equipped&&magic.selected?'点击地面施法 · E 释放 · WASD 移动 · Esc 切回移动':'WASD / 方向键 · 点击地面移动 · Q 魔杖 · 滚轮缩放'
 }

 function clearRoute(){goal=null;state.route=[];state.routeTitle=''}
 function loading(message){state.ready=false;magic.clear();shadow.visible=false;keys.clear();clearRoute();$('tourLoading').hidden=false;$('tourMessage').textContent=message;$('tourRetry').hidden=true}
 function failure(error){console.error(error);loading('场景或装扮尚未准备好：'+error.message);$('tourRetry').hidden=false}
 function clip(actor,name,data){
  const [frames,fps,channels]=data,tracks=[];
  for(const [bone,property,raw,packing] of channels){if(!actor.root.getObjectByName(bone))continue;const values=decodeMotionValues(property,raw,packing),width=property==='quaternion'?4:3;
   if(bone.toLowerCase()==='bip001'&&property==='position')for(let i=0;i<values.length;i+=3){values[i]=values[0];values[i+2]=values[2]}
   const times=Float32Array.from({length:values.length/width},(_,i)=>i/fps);tracks.push(new (property==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack)(bone+'.'+property,times,values))
  }
  return new T.AnimationClip(name,(frames-1)/fps,tracks)
 }
 function play(name,loop=true,duration=null){
  if(state.action===name&&state.actionLoop&&loop)return;const action=state.actions[name];if(!action)return;
  if(state.action&&state.actions[state.action]!==action)state.actions[state.action].fadeOut(.14);
  action.reset().setEffectiveWeight(1).setEffectiveTimeScale(duration?action.getClip().duration/duration:1).setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
  action.clampWhenFinished=!loop;action.fadeIn(.12).play();state.action=name;state.actionLoop=loop
 }
 function resetView(){
  magic.clear();position.copy(origin);if(state.room.spawn)position.fromArray(state.room.spawn);clearRoute();keys.clear();state.actor.root.position.copy(position);state.actor.root.rotation.y=0;controls.target.copy(position).add(new T.Vector3(0,isWorld()?9:5,0));camera.fov=isWorld()?58:42;camera.updateProjectionMatrix();
  camera.position.copy(controls.target).add(state.room.duetOffset?new T.Vector3().fromArray(state.room.duetOffset):isWorld()?(state.room.theme==='bank'?new T.Vector3(0,10,-35):new T.Vector3(0,16,-49)):state.room.layout==='asset-exhibit'?new T.Vector3(32,24,-50):state.room.layout==='architectural-hall'?new T.Vector3(16,20,-55):new T.Vector3(23,15,-37));
  controls.update();play(magic.equipped?'idle_battle_mz01':'idle');renderMap()
 }
 function setupWorldNav(room){
  $('tourWorldNav').hidden=!isWorld();$('tourOverview').hidden=!isWorld();$('tourTravel').hidden=true;travelLink=null;$('tourPlaces').replaceChildren();
  if(!isWorld())return;
  for(const [i,p] of room.places.entries()){const option=document.createElement('option');option.value=i;option.textContent=p.title;$('tourPlaces').append(option)}
  $('tourRouteState').textContent='选择地点或点击地面';$('tourMap').hidden=false;$('tourMapToggle').textContent='−';$('tourMapToggle').setAttribute('aria-pressed','true');
 }
 async function open(room,sex){
  const rev=++state.revision;loading('正在打开 '+room.title+'…');
  try{
   const [nextModel,actor,motions]=await Promise.all([room.layout==='exploration-world'?LocalExploration.load(room):LocalDanceStages.load(room),createBallroomAvatar(sex,true,{defaultClothing:sex==='male'?'921016':'10423005',withWand:true}),fetch('duel/motions-'+sex+'.json').then(r=>{if(!r.ok)throw Error('角色动作不可用');return r.json()})]);
   if(rev!==state.revision){disposeBallroomObject(nextModel);actor.dispose();return}
   disposeBallroomObject(model);state.actor?.dispose();model=nextModel;state.actor=actor;state.room=room;scene.add(model,actor.root);lighting.configure(room,model);SceneLighting.mark(actor.root);
   scene.background=new T.Color(room.background||(room.id==='wuhui_xingkong'?'#141b35':'#261c16'));
   scene.fog=room.haze?new T.FogExp2(room.haze.color,room.haze.density):isWorld()&&room.theme!=='bank'?new T.FogExp2(room.background,.0025):null;
   controls.maxDistance=isWorld()?105:room.layout==='architectural-hall'?90:room.id==='wuhui_01'?85:180;
   origin.fromArray(room.origin);plane.constant=-origin.y;state.action=null;state.actionLoop=true;state.actions=Object.fromEntries(Object.entries(motions).map(([name,data])=>[name,actor.mixer.clipAction(clip(actor,name,data))]));magic.syncActor();
   setupWorldNav(room);resetView();$('tourTitle').textContent=room.title;$('tourDance').hidden=room.layout==='asset-exhibit'||isWorld();$('tourDance').href='ballroom.html?scene='+encodeURIComponent(room.id);
   $('tourStatus').textContent=isWorld()?'自由探索 · '+room.places[0].title:room.layout==='asset-exhibit'?'已载入寝室装扮 · 归档独立物件的新布局展台':'已载入寝室装扮 · '+(room.layout==='architectural-hall'?'整座大厅和侧廊可漫游':'可在舞台区域漫游');
   shadow.visible=isWorld();state.ready=true;syncMagicUI();$('tourLoading').hidden=true
  }catch(error){if(rev===state.revision)failure(error)}
 }
 function constrain(v){
  if(isWorld())return v.copy(LocalExploration.move(position,v,model.userData));
  if(model?.userData.walkBounds)return LocalArchitecture.constrainWalk(v,model.userData.walkBounds,model.userData.walkObstacles,origin);
  const r=state.room.roamRadius||radii[state.room.id]||35;
  for(const obstacle of model?.userData.walkObstacles||[]){const x=v.x-origin.x-obstacle.x,z=v.z-origin.z-obstacle.z,l=Math.hypot(x,z);if(l<obstacle.radius){const a=l>.01?x/l:1,b=l>.01?z/l:0;v.x=origin.x+obstacle.x+a*obstacle.radius;v.z=origin.z+obstacle.z+b*obstacle.radius}}
  const x=v.x-origin.x,z=v.z-origin.z,l=Math.hypot(x,z);if(l>r){v.x=origin.x+x/l*r;v.z=origin.z+z/l*r}v.y=origin.y;return v
 }
 function navigate(destination,title='选定地点'){
  if(!state.ready||magic.casting)return;
  if(isWorld()){
   const points=LocalExploration.route(position,destination,model.userData);clearRoute();
   if(!points.length){$('tourRouteState').textContent='该地点不可到达，试试附近路面';return}
   state.route=points;state.routeTitle=title;goal=state.route.shift();$('tourRouteState').textContent='沿路前往 · '+title;renderMap()
  }else goal=constrain(destination.clone())
 }
 function renderMap(){
  if(!isWorld())return;
  travelLink=(state.room.links||[]).find(p=>Math.hypot(p.x-position.x,p.z-position.z)<18)||null;$('tourTravel').hidden=!travelLink;if(travelLink)$('tourTravel').textContent=travelLink.title+' →';
  if($('tourMap').hidden)return;
  const map=$('tourMap'),c=map.getContext('2d'),w=map.width,h=map.height,b=model.userData.walkBounds,s=Math.min((w-20)/(b.maxX-b.minX),(h-20)/(b.maxZ-b.minZ)),ox=(w-(b.maxX-b.minX)*s)/2,oy=(h-(b.maxZ-b.minZ)*s)/2;
  const px=x=>ox+(x-b.minX)*s,py=z=>oy+(b.maxZ-z)*s;
  c.fillStyle='#1a2b2a';c.fillRect(0,0,w,h);c.fillStyle='#34463d';c.fillRect(ox,oy,(b.maxX-b.minX)*s,(b.maxZ-b.minZ)*s);c.strokeStyle='#a98d58';c.strokeRect(ox,oy,(b.maxX-b.minX)*s,(b.maxZ-b.minZ)*s);
  c.fillStyle='#847259';for(const o of model.userData.walkRects)c.fillRect(px(o.x-o.w/2),py(o.z+o.d/2),Math.max(1,o.w*s),Math.max(1,o.d*s));
  for(const o of model.userData.walkObstacles){c.beginPath();c.arc(px(o.x),py(o.z),Math.max(1.5,o.radius*s),0,Math.PI*2);c.fill()}
  if(goal){c.strokeStyle='#aee6c9';c.lineWidth=1.5;c.beginPath();c.moveTo(px(position.x),py(position.z));for(const q of [goal,...state.route])c.lineTo(px(q.x),py(q.z));c.stroke()}
  c.textAlign='center';c.textBaseline='middle';c.font='9px system-ui';for(const link of state.room.links||[]){c.fillStyle='#e49b71';c.fillRect(px(link.x)-3,py(link.z)-3,6,6)}
  for(const [i,p] of state.room.places.entries()){c.fillStyle='#e3c18c';c.beginPath();c.arc(px(p.x),py(p.z),5,0,Math.PI*2);c.fill();c.fillStyle='#26332b';c.fillText(i+1,px(p.x),py(p.z)+.5)}
  c.fillStyle='#f7faf0';c.strokeStyle='#172b29';c.lineWidth=1.5;c.beginPath();c.arc(px(position.x),py(position.z),4.0,0,Math.PI*2);c.fill();c.stroke();
  const nearest=state.room.places.reduce((a,p)=>!a||Math.hypot(p.x-position.x,p.z-position.z)<Math.hypot(a.x-position.x,a.z-position.z)?p:a,null);
  $('tourStatus').textContent='自由探索 · '+(Math.hypot(nearest.x-position.x,nearest.z-position.z)<25?nearest.title:'附近：'+nearest.title);
  map._coord={s,ox,oy,b};
 }
 function update(dt,now){
  if(!state.ready)return;camera.getWorldDirection(forward);forward.y=0;forward.normalize();right.set(-forward.z,0,forward.x);direction.set(0,0,0);
  const dx=Number(keys.has('d'))-Number(keys.has('a')),dz=Number(keys.has('w'))-Number(keys.has('s'));
  if(magic.casting){direction.set(0,0,0)}else if(dx||dz){if(goal&&isWorld())$('tourRouteState').textContent='自由移动';clearRoute();direction.addScaledVector(forward,dz).addScaledVector(right,dx)}
  else if(goal){
   direction.copy(goal).sub(position);direction.y=0;
   if(direction.length()<.5){if(state.route.length){goal=state.route.shift();direction.copy(goal).sub(position);direction.y=0}else{if(isWorld()&&state.routeTitle)$('tourRouteState').textContent='已到达 · '+state.routeTitle;clearRoute();direction.set(0,0,0)}}
  }
  const distance=direction.length();
  if(distance>.001){next.copy(position).addScaledVector(direction.normalize(),Math.min((isWorld()?24:15)*dt,goal?distance:Infinity));constrain(next);delta.subVectors(next,position);
   if(delta.lengthSq()>.000001){position.copy(next);state.actor.root.position.copy(position);state.actor.root.rotation.y=Math.atan2(direction.x,direction.z);camera.position.add(delta);controls.target.add(delta);play('walk')}
   else{play(magic.equipped?'idle_battle_mz01':'idle');if(goal&&isWorld()){$('tourRouteState').textContent='道路暂时受阻，可手动绕行';clearRoute()}}
  }else if(!magic.casting)play(magic.equipped?'idle_battle_mz01':'idle');
  state.actor.mixer.update(dt);magic.tick(dt);window.OutfitFX?.step(state.actor.effects,dt,state.action==='walk');controls.update();
  if(isWorld()){LocalExploration.camera(camera.position,controls.target,model.userData);camera.lookAt(controls.target);shadow.position.set(position.x,.07,position.z);if(now-lastMap>100){lastMap=now;renderMap()}}
  else if(model?.userData.cameraBounds){LocalArchitecture.constrainCamera(camera.position,model.userData.cameraBounds,controls.target,model.userData.walkObstacles);camera.lookAt(controls.target)}
 }
 const keyMap={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'};
 addEventListener('keydown',e=>{
  const k=keyMap[e.key.toLowerCase()]||e.key.toLowerCase();if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(['w','a','s','d'].includes(k)&&!(/BUTTON/.test(e.target.tagName))){e.preventDefault();keys.add(k)}
  if(!state.ready||e.repeat)return;
  if(k==='q'){e.preventDefault();magic.equip(!magic.equipped)}
  else if(['1','2','3','4'].includes(k)){e.preventDefault();if(!magic.ready){magic.equip(true);magic.load().then(()=>{if(magic.equipped&&magic.ready)magic.select(magic.cards[+k-1]?.id)})}else magic.select(magic.cards[+k-1]?.id)}
  else if(k==='e'&&magic.equipped){e.preventDefault();magic.cast()}
  else if(k==='escape'&&!document.body.classList.contains('tour-immersive')&&magic.equipped&&!magic.casting)magic.moveMode()
 });
 addEventListener('keyup',e=>keys.delete(keyMap[e.key.toLowerCase()]||e.key.toLowerCase()));addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear()});
 for(const b of $('tourPad').children){b.onpointerdown=e=>{e.preventDefault();keys.add(b.dataset.move);b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(b.dataset.move)}
 renderer.domElement.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)pointer={x:e.clientX,y:e.clientY,id:e.pointerId}});
 function floorPoint(e){const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);return ray.ray.intersectPlane(plane,hit)?hit.clone():null}
 renderer.domElement.addEventListener('pointermove',e=>{if(state.ready&&magic.equipped&&magic.selected&&!pointer)magic.point(floorPoint(e))});
 renderer.domElement.addEventListener('pointerleave',()=>magic.point(null));renderer.domElement.addEventListener('pointercancel',()=>{pointer=null;magic.point(null)});
 renderer.domElement.addEventListener('pointerup',e=>{if(!state.ready||!pointer||pointer.id!==e.pointerId)return;const p=pointer;pointer=null;if(Math.hypot(p.x-e.clientX,p.y-e.clientY)>8)return;const point=floorPoint(e);if(point){if(magic.equipped&&magic.selected)magic.cast(point);else navigate(point)}});
 $('tourWand').onclick=()=>{magic.equip(!magic.equipped);$('tourWand').blur()};$('tourMoveMode').onclick=()=>{magic.moveMode();$('tourMoveMode').blur()};$('tourCast').onclick=()=>{magic.cast();$('tourCast').blur()};
 $('tourMap').onclick=e=>{const map=$('tourMap'),m=map._coord;if(!m||!state.ready)return;const r=map.getBoundingClientRect(),x=(e.clientX-r.left)*map.width/r.width,z=(e.clientY-r.top)*map.height/r.height;navigate(new T.Vector3(m.b.minX+(x-m.ox)/m.s,0,m.b.maxZ-(z-m.oy)/m.s),'地图选点')};
 $('tourGo').onclick=()=>{if(!isWorld()||!state.ready)return;const p=state.room.places[+$('tourPlaces').value];if(p)navigate(new T.Vector3(p.x,0,p.z),p.title);$('tourGo').blur()};
 $('tourMapToggle').onclick=()=>{const map=$('tourMap');map.hidden=!map.hidden;$('tourMapToggle').setAttribute('aria-pressed',String(!map.hidden));$('tourMapToggle').setAttribute('aria-label',map.hidden?'展开地图':'收起地图');$('tourMapToggle').textContent=map.hidden?'+':'−';renderMap()};
 $('tourReset').onclick=()=>{if(state.ready){resetView();$('tourRouteState').textContent='选择地点或点击地面';$('tourReset').blur()}};
 $('tourRetry').onclick=()=>location.reload();
 function chooseRoom(id,arrival=null){const room=state.rooms.find(r=>r.id===id);if(!room)return;$('tourRoom').value=id;const key=room.layout==='exploration-world'?'world':room.layout==='asset-exhibit'?'exhibit':'scene';history.replaceState(null,'','scene-tour.html?'+key+'='+encodeURIComponent(id));return open(arrival?{...room,spawn:arrival}:room,$('tourSex').value)}
 $('tourRoom').onchange=()=>chooseRoom($('tourRoom').value);$('tourSex').onchange=()=>open(state.rooms.find(r=>r.id===$('tourRoom').value),$('tourSex').value);
 $('tourTravel').onclick=()=>{if(travelLink&&state.ready)chooseRoom(travelLink.to,travelLink.arrival)};
 $('tourOverview').onclick=()=>{if(!isWorld()||!state.ready)return;camera.fov=62;camera.updateProjectionMatrix();camera.position.copy(controls.target).add(state.room.theme==='bank'?new T.Vector3(0,16,-42):new T.Vector3(17,34,-72));controls.update();$('tourOverview').blur()};
 function immersive(value){document.body.classList.toggle('tour-immersive',value);$('tourRestore').hidden=!value;if(value)document.activeElement?.blur()}
 $('tourHide').onclick=()=>immersive(true);$('tourRestore').onclick=()=>immersive(false);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('tour-immersive'))immersive(false);else if(e.key.toLowerCase()==='h'&&!e.repeat&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();immersive(!document.body.classList.contains('tour-immersive'))}});

 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
 renderer.setAnimationLoop(now=>{const dt=Math.min(.05,(now-last)/1000);last=now;update(dt,now);model?.userData.updateDanceFloor?.(now/1000,position,position);lighting.focus(position);renderer.render(scene,camera)});
 (async()=>{
  const [base,extra,worlds]=await Promise.all([fetch('ballroom/catalog.json').then(r=>r.json()),fetch('local/ballroom-venues.json').then(r=>r.json()),fetch('local/exploration-worlds.json').then(r=>r.json())]);
  state.rooms=[...worlds,...base.scenes,...extra];const query=new URLSearchParams(location.search),exhibitId=query.get('exhibit');
  if(exhibitId){const index=await fetch('local/scene-exhibits.json').then(r=>{if(!r.ok)throw Error('素材展台索引不可用');return r.json()});const room=index.exhibits[exhibitId];if(!room)throw Error('未找到对应的素材展台');state.rooms.push(room)}
  for(const [label,rooms] of [['自由探索',worlds],['舞会及舞台',[...base.scenes,...extra]],['素材展台',exhibitId?state.rooms.slice(-1):[]]]){
   if(!rooms.length)continue;const group=document.createElement('optgroup');group.label=label;for(const room of rooms){const o=document.createElement('option');o.value=room.id;o.textContent=room.title;group.append(o)}$('tourRoom').append(group)
  }
  const requested=exhibitId||query.get('world')||query.get('scene');$('tourRoom').value=state.rooms.some(r=>r.id===requested)?requested:state.rooms[0].id;
  $('tourSex').value=ballroomStored('playerSex','male')==='female'?'female':'male';await open(state.rooms.find(r=>r.id===$('tourRoom').value),$('tourSex').value);
  window.sceneTour={state,scene,renderer,camera,position,origin,magic,get navigation(){return model?.userData},get goal(){return goal}}
 })().catch(failure);
 addEventListener('pagehide',()=>{renderer.setAnimationLoop(null);magic.dispose();state.actor?.dispose();disposeBallroomObject(model);controls.dispose();renderer.dispose()},{once:true});
})();
