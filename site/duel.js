/* global THREE, DuelCore, DuelCamera, DuelStoneView, NativeDuelFX, createBallroomAvatar, decodeMotionValues, ballroomStored, ballroomSave */
(() => {
 'use strict';
 const T=THREE,$=id=>document.getElementById(id),stage=$('duelStage'),labels=$('worldLabels');
 const descriptions={fire:['范围伤害','让火焰在目标区域绽放，对范围内的木桩造成多次伤害。'],bolt:['弹射咒语','瞄准一只木桩，咒语命中后会继续弹向附近的目标。'],shield:['防护魔咒','在脚下撑起护盾。打开「木桩回击」，练习抵挡来袭的咒语。'],stone:['召唤卡 · 6 魔力','在左侧半场召唤两位石像士兵。自动追击，入场及每攻击四次嘲讽减伤。']};
 const state={ready:false,selected:'1002',actor:null,actorRevision:0,clips:{},currentAction:null,actionName:'',aim:null,hasPointer:false,projectiles:new Map(),dummies:new Map(),stoneLabels:new Map(),stoneGuards:new Map(),floaters:[],shield:null,shieldFX:null,clock:0,pausedByVisibility:false};
 let lighting,renderer,scene,camera,controls,fx,sim,catalog,room,aimMarker,aimLine,moveMarker,stoneView,cameraSource,stoneConfig,lastFrame=0;
 const stoneAim=[];
 const keys=new Set(),ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0),projected=new T.Vector3();
 function announce(text){$('trainingEvent').textContent=text}
 function ring(radius,color,opacity=.7){const m=new T.Mesh(new T.RingGeometry(radius-.35,radius+.35,80),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=.22;m.renderOrder=20;return m}
 function frameView(){
  const top=document.querySelector('.duel-header').getBoundingClientRect().bottom+12,bottom=innerHeight-document.querySelector('.spell-dock').getBoundingClientRect().top+18;
  DuelCamera.frame(camera,controls,cameraSource,innerWidth,innerHeight,{top,bottom})
 }
 function resize(){
  renderer.setSize(innerWidth,innerHeight);frameView()
 }
 function initRenderer(){
  scene=new T.Scene();scene.background=new T.Color('#161715');
  camera=new T.PerspectiveCamera(cameraSource.fov,innerWidth/innerHeight,cameraSource.near,cameraSource.far);
  renderer=new T.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.localClippingEnabled=true;
  stage.append(renderer.domElement);controls=new T.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.1;controls.enablePan=false;controls.minPolarAngle=.9;controls.maxPolarAngle=1.2;controls.minAzimuthAngle=Math.PI;controls.maxAzimuthAngle=Math.PI;controls.minDistance=900;controls.maxDistance=8000;
  controls.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE};controls.touches={ONE:null,TWO:T.TOUCH.DOLLY_ROTATE};
  lighting=SceneLighting.create(scene,renderer);
  aimMarker=ring(30,0xffbf65,.85);scene.add(aimMarker);aimLine=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineDashedMaterial({color:0xc6db92,dashSize:3,gapSize:2,transparent:true,opacity:.7}));scene.add(aimLine);
  moveMarker=ring(2.8,0xe4d3ad,.85);moveMarker.visible=false;scene.add(moveMarker);
  for(let i=0;i<2;i++){const marker=ring(6,0xd2b47b,.85);marker.visible=false;stoneAim.push(marker);scene.add(marker)}
  frameView();resize();addEventListener('resize',resize);renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('画面暂时中断，请重新进入训练场'))});
 }
 function makeDummy(target){
  const root=new T.Group(),wood=new T.MeshStandardMaterial({color:0x8c6140,roughness:.9}),dark=new T.MeshStandardMaterial({color:0x443729,roughness:1}),brass=new T.MeshStandardMaterial({color:0xc29a62,metalness:.4,roughness:.6});
  const add=(geo,mat,pos,rot=0)=>{const o=new T.Mesh(geo,mat);o.position.set(...pos);o.rotation.z=rot;root.add(o);return o};
  add(new T.CylinderGeometry(6,7,1,12),dark,[0,.5,0]);add(new T.CylinderGeometry(.9,1.4,7,10),dark,[0,4,0]);
  add(new T.CylinderGeometry(3.8,2.8,9,10),wood,[0,10,0]);add(new T.SphereGeometry(2.5,12,10),wood,[0,17,0]);
  add(new T.CylinderGeometry(.8,.8,15,10),wood,[0,13,0],Math.PI/2);
  for(const y of [7,12])add(new T.CylinderGeometry(3.4,3.4,.55,12),brass,[0,y,0]);
  const targetRing=new T.Mesh(new T.TorusGeometry(2,.3,6,24),brass);targetRing.position.set(3.2,11,0);targetRing.rotation.y=Math.PI/2;root.add(targetRing);
  root.position.set(target.x,0,target.z);SceneLighting.mark(root);scene.add(root);const footprint=ring(7,0xbba27b,.55);root.add(footprint);
  const label=document.createElement('div');label.className='world-label';label.innerHTML='<span class="target-name"></span><div class="target-life"><i></i></div><small></small>';label.querySelector('span').textContent=target.name;labels.append(label);
  state.dummies.set(target.id,{root,label,materials:[wood,dark,brass],flash:0})
 }
 function nativeClip(actor,name,data){
  const [frames,fps,channels]=data,tracks=[];
  for(const [bone,property,raw,packing] of channels){
   if(!actor.root.getObjectByName(bone))continue;
   const values=decodeMotionValues(property,raw,packing),width=property==='quaternion'?4:3,times=Float32Array.from({length:values.length/width},(_,i)=>i/fps);
   tracks.push(new (property==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack)(bone+'.'+property,times,values))
  }
  return new T.AnimationClip(name,(frames-1)/fps,tracks)
 }
 async function loadActor(sex){
  const revision=++state.actorRevision;state.ready=false;$('duelLoading').hidden=false;$('loadingMessage').textContent='巫师正在拿起魔杖…';
  const response=await fetch('duel/motions-'+sex+'.json');if(!response.ok)throw Error('施法动作暂时无法读取');const data=await response.json();
  const actor=await createBallroomAvatar(sex,true,{defaultClothing:sex==='male'?'921016':'10423005',withWand:true});
  if(revision!==state.actorRevision){actor.dispose();return}
  state.actor?.dispose();state.actor=actor;state.clips=Object.fromEntries(Object.entries(data).map(([n,d])=>[n,nativeClip(actor,n,d)]));state.currentAction=null;state.actionName='';SceneLighting.mark(actor.root);scene.add(actor.root);actor.root.position.set(sim.player.x,0,sim.player.z);actor.root.rotation.y=sim.player.angle;
  playAction('idle_battle_mz01',true);ballroomSave('playerSex',sex)
 }
 function playAction(name,loop,duration){
  if(state.actionName===name&&loop)return;
  const clip=state.clips[name]||state.clips.idle;if(!clip||!state.actor)return;
  state.currentAction?.fadeOut(.12);const action=state.actor.mixer.clipAction(clip);action.reset();action.enabled=true;action.setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);action.clampWhenFinished=!loop;action.setEffectiveTimeScale(duration?clip.duration/duration:1);action.setEffectiveWeight(1);action.fadeIn(.12).play();state.currentAction=action;state.actionName=name
 }
 function populateCards(){
  for(const [i,c] of catalog.cards.entries()){
   const button=document.createElement('button');button.className='spell-card';button.dataset.card=c.id;button.setAttribute('aria-label',`${c.name}，${c.cost} 点魔力，快捷键 ${i+1}`);button.setAttribute('aria-pressed','false');
   const img=new Image();img.src=c.art;img.alt='';button.append(img);const name=document.createElement('strong');name.textContent=c.name;button.append(name);
   const cost=document.createElement('span');cost.className='card-cost';cost.textContent=c.cost;button.append(cost);const key=document.createElement('span');key.className='card-key';key.textContent=i+1;button.append(key);button.onclick=()=>select(c.id);$('spellHand').append(button)
  }
  for(let i=0;i<10;i++)$('manaPips').append(document.createElement('i'));select(state.selected)
 }
 function select(id){
  state.selected=id;state.hasPointer=false;
  for(const b of $('spellHand').children)b.setAttribute('aria-pressed',String(b.dataset.card===id));$('moveMode').setAttribute('aria-pressed',String(!id));
  const card=sim.cards.get(id);
  if(card){const [tag,description]=descriptions[card.kind];$('spellCategory').textContent=tag;$('spellName').textContent=card.name;$('spellDescription').textContent=description;$('castSpell').textContent='试放魔咒';$('castSpell').disabled=!state.ready;state.aim=defaultAim(card)}
  else{$('spellCategory').textContent='走位练习';$('spellName').textContent='移动巫师';$('spellDescription').textContent='点击左侧己方半场移动，或用 WASD 调整位置。数字键 1 至 4 选择魔咒。';$('castSpell').textContent='选择魔咒';$('castSpell').disabled=true}
  updateAim()
 }
 function defaultAim(card){const t=sim.targets.find(t=>t.hp>0)||sim.targets[0];return card.kind==='shield'?{x:sim.player.x,z:sim.player.z}:card.kind==='stone'?{x:30,z:0}:card.kind==='fire'?{x:-43,z:4}:{x:t.x,z:t.z}}
 function cast(point){
  if(!state.ready||!state.selected)return;const card=sim.cards.get(state.selected),result=sim.cast(card.id,point||defaultAim(card));if(!result.ok)announce(result.reason);else consumeEvents()
 }
 function pointAt(clientX,clientY){const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new T.Vector2((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2),camera);const hit=ray.ray.intersectPlane(floor,new T.Vector3());return hit?{x:hit.x,z:hit.z}:null}
 function bindInput(){
  let pointer=null,multiTouch=false;const touches=new Set();
  renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){touches.add(e.pointerId);if(touches.size>1)multiTouch=true}if(e.button===0)pointer={x:e.clientX,y:e.clientY,id:e.pointerId}});
  renderer.domElement.addEventListener('pointermove',e=>{if(!state.ready||touches.size>1)return;state.aim=pointAt(e.clientX,e.clientY);state.hasPointer=Boolean(state.aim);updateAim()});
  renderer.domElement.addEventListener('pointerup',e=>{
   const gesture=multiTouch;touches.delete(e.pointerId);if(touches.size===0)multiTouch=false;
   if(e.button!==0||!pointer||pointer.id!==e.pointerId||gesture||Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>9){pointer=null;return}pointer=null;
   const point=pointAt(e.clientX,e.clientY);if(!point||!state.ready||sim.paused)return;
   if(state.selected)cast(point);else{sim.moveTo(point);moveMarker.position.set(sim.moveGoal.x,.3,sim.moveGoal.z);moveMarker.visible=true}stage.focus({preventScroll:true})
  });
  renderer.domElement.addEventListener('pointercancel',()=>{pointer=null;touches.clear();multiTouch=false});
  renderer.domElement.addEventListener('pointerleave',()=>{state.hasPointer=false;pointer=null});
  addEventListener('keydown',e=>{
   if(e.target.matches('input,select,textarea')||!state.ready)return;
   const key=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();keys.add(key)}
   if(!e.repeat&&['1','2','3','4'].includes(key)){e.preventDefault();select(catalog.cards[+key-1].id)}
   if(key==='escape'){select(null);$('trainingSettings').hidden=true;$('toggleSettings').setAttribute('aria-expanded','false')}
   if(key==='p'&&!e.repeat){e.preventDefault();pause(!sim.paused)}
   if(key==='enter'&&e.target===stage){e.preventDefault();cast(state.aim)}
  });
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>{keys.clear();sim?.setMove(0,0)});
  document.addEventListener('visibilitychange',()=>{if(!sim||!state.ready)return;if(document.hidden&&!sim.paused){state.pausedByVisibility=true;pause(true)}else if(!document.hidden&&state.pausedByVisibility){state.pausedByVisibility=false;pause(false)}});
  $('castSpell').onclick=()=>cast(state.hasPointer?state.aim:undefined);$('moveMode').onclick=()=>select(null);$('resetView').onclick=frameView;
  $('pauseTraining').onclick=()=>pause(!sim.paused);$('resumeTraining').onclick=()=>pause(false);$('closePause').onclick=()=>{pause(false);$('pauseTraining').focus()};
  $('resetTraining').onclick=()=>{sim.reset();keys.clear();pause(false);consumeEvents();announce('木桩已复原，开始新一轮练习。')};
  $('unlimitedMagic').onchange=e=>sim.unlimited=e.target.checked;
  $('retaliation').onchange=e=>{sim.retaliate=e.target.checked;announce(sim.retaliate?'木桩开始回击，试试统统加护。':'木桩已停止回击。')};
  $('toggleSettings').onclick=()=>{const open=$('trainingSettings').hidden;$('trainingSettings').hidden=!open;$('toggleSettings').setAttribute('aria-expanded',String(open))};
  $('closeTrainingSettings').onclick=()=>{$('trainingSettings').hidden=true;$('toggleSettings').setAttribute('aria-expanded','false');$('toggleSettings').focus()};
  $('playerSex').onchange=async e=>{pause(true);try{await loadActor(e.target.value);state.ready=true;$('duelLoading').hidden=true;sim.reset();pause(false);consumeEvents();select(state.selected)}catch(error){fail(error)}};
  $('retryTraining').onclick=()=>location.reload()
 }
 function pause(value){sim.setPaused(value);keys.clear();$('pauseOverlay').hidden=!value;$('pauseTraining').textContent=value?'继续':'暂停';$('pauseTraining').setAttribute('aria-pressed',String(value));lastFrame=performance.now()}
 function updateAim(){
  if(!sim||!aimMarker)return;const card=sim.cards.get(state.selected);aimMarker.visible=Boolean(card&&['fire','shield'].includes(card.kind)&&state.ready&&!sim.paused);aimLine.visible=Boolean(card?.kind==='bolt'&&state.ready&&!sim.paused);
  for(const marker of stoneAim)marker.visible=Boolean(card?.kind==='stone'&&state.ready&&!sim.paused);
  if(!card)return;const aim=card.kind==='shield'?sim.player:state.aim||defaultAim(card);
  if(card.kind==='stone')for(const [i,marker] of stoneAim.entries()){
   marker.position.set(Math.max(6,Math.min(92,aim.x)),.25,Math.max(-46,Math.min(46,aim.z))+stoneConfig.rules.formation[i]);marker.material.color.set(aim.x>=4&&aim.x<=94&&Math.abs(aim.z)<=71?card.color:'#e26c55')
  }
  if(aimMarker.visible){const radius=card.kind==='shield'?25:30;aimMarker.scale.setScalar(radius/30);aimMarker.position.set(Math.max(-98,Math.min(98,aim.x)),.25,Math.max(-76,Math.min(76,aim.z)));aimMarker.material.color.set(card.color)}
  if(aimLine.visible){const attr=aimLine.geometry.attributes.position;attr.setXYZ(0,sim.player.x,.5,sim.player.z);attr.setXYZ(1,aim.x,.5,aim.z);attr.needsUpdate=true;aimLine.geometry.computeBoundingSphere();aimLine.computeLineDistances()}
 }
 function vector(point,y=0){return new T.Vector3(point.x,y,point.z)}
 function addProjectile(q){
  const root=new T.Group();root.position.set(q.x,10,q.z);scene.add(root);
  const color=q.kind==='fire'?0xffb15b:q.kind==='bolt'?0xc6e78d:0xeea78e;
  const glow=new T.Mesh(new T.SphereGeometry(q.kind==='enemy'?1.2:.65,8,6),new T.MeshBasicMaterial({color,toneMapped:false}));root.add(glow);
  const effect=q.kind==='enemy'?null:fx.spawn(q.kind==='fire'?'fireFly':'boltFly',root.position,{duration:10,scale:q.kind==='fire'?.6:.65,follow:o=>{o.position.copy(root.position);o.rotation.y=root.rotation.y}});
  const material=new T.LineBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,toneMapped:false}),trail=new T.Line(new T.BufferGeometry(),material);scene.add(trail);
  state.projectiles.set(q.id,{root,effect,trail,history:[]})
 }
 function disposeProjectile(view){fx.stop(view.effect);view.root.parent?.remove(view.root);view.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});view.trail.parent?.remove(view.trail);view.trail.geometry.dispose();view.trail.material.dispose()}
 function shieldMesh(point){
  const material=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0},health:{value:1}},
   vertexShader:'varying vec3 n; varying vec3 v; varying vec3 p; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); p=position; gl_Position=projectionMatrix*mv; }',
   fragmentShader:'varying vec3 n; varying vec3 v; varying vec3 p; uniform float time; uniform float health; void main(){ float rim=pow(1.0-abs(dot(normalize(n),normalize(v))),2.4); float wave=pow(max(0.0,sin(p.y*0.8-time*2.5)),16.0)*0.12; float base=0.025+rim*0.42+wave; gl_FragColor=vec4(mix(vec3(0.25,0.54,0.72),vec3(0.7,0.92,1.0),rim),base*(0.5+health*0.5)); }'});
  const mesh=new T.Mesh(new T.SphereGeometry(25,40,24,0,Math.PI*2,0,Math.PI/2),material);mesh.position.set(point.x,.2,point.z);scene.add(mesh);return mesh
 }
 function floatDamage(e){const el=document.createElement('span');el.className='damage-number '+(e.kind==='enemy'?'enemy':e.type==='shieldHit'?'shield':'');el.textContent=e.type==='shieldHit'?'抵挡 '+e.amount:'−'+e.amount;labels.append(el);state.floaters.push({el,point:e.point,age:0})}
 function clearView(){
  fx.clear();for(const view of state.projectiles.values())disposeProjectile(view);state.projectiles.clear();for(const f of state.floaters)f.el.remove();state.floaters=[];
  stoneView.clear();for(const label of state.stoneLabels.values())label.remove();state.stoneLabels.clear();state.stoneGuards.clear();
  if(state.shield){state.shield.parent?.remove(state.shield);state.shield.geometry.dispose();state.shield.material.dispose();state.shield=null}state.shieldFX=null;moveMarker.visible=false;state.actionName='';playAction('idle_battle_mz01',true)
 }
 function consumeEvents(){
  for(const e of sim.drain()){
   if(e.type==='reset'){clearView();continue}
   if(e.type==='cast'){
    playAction(e.action,false,e.duration);announce(sim.cards.get(e.cardId).name+' · 施放');
    if(e.kind!=='shield'){const effect=fx.spawn(e.kind==='stone'?'stoneCast':e.kind==='fire'?'fireCast':'boltCast',vector(e.point),{duration:.8,scale:.65});if(effect)effect.root.rotation.y=sim.player.angle}
   }
   if(e.type==='projectile')addProjectile(e.projectile);
   if(e.type==='projectileEnd'){const view=state.projectiles.get(e.id);if(view){disposeProjectile(view);state.projectiles.delete(e.id)}}
   if(e.type==='fireArea')fx.spawn('fireHit',vector(e.point),{duration:e.duration,scale:.65});
   if(e.type==='damage'){
    floatDamage(e);const dummy=state.dummies.get(e.targetId);if(dummy)dummy.flash=.3;
    if(e.targetId.startsWith('stone-'))stoneView.hit(e.targetId);
    if(e.kind==='bolt')fx.spawn('boltHit',vector(e.point,4),{duration:.8,scale:.7});
    if(e.kind==='stone')fx.spawn('stoneHit',vector(e.point,8),{duration:.65,scale:.75});
    if(e.kind==='enemy'&&e.targetId==='player')announce('受到木桩回击，试试用护盾或石像士兵保护自己。')
   }
   if(e.type==='stoneBorn')fx.spawn('stoneBorn',vector(e.point),{duration:3.5,scale:stoneConfig.scale});
   if(e.type==='stoneTaunt'){
    const unit=sim.units.find(u=>u.id===e.id);fx.stop(state.stoneGuards.get(e.id));
    fx.spawn('stoneTaunt',vector(e.point),{duration:.9,scale:stoneConfig.scale});
    if(unit)state.stoneGuards.set(e.id,fx.spawn('stoneGuard',vector(e.point),{duration:e.duration,scale:stoneConfig.scale,follow:root=>root.position.set(unit.x,0,unit.z)}));
    announce('石像士兵施放嘲讽，4 秒内受到的伤害减少 99%。')
   }
   if(e.type==='stoneStrike'){const effect=fx.spawn('stoneAttack',vector(e.point),{duration:.9,scale:stoneConfig.scale});if(effect)effect.root.rotation.y=e.angle}
   if(e.type==='stoneDead'){fx.stop(state.stoneGuards.get(e.id));state.stoneGuards.delete(e.id);fx.spawn('stoneDie',vector(e.point),{duration:1.6,scale:stoneConfig.scale})}
   if(e.type==='shieldBorn'){
    state.shield=shieldMesh(e.point);fx.spawn('shieldBorn',vector(e.point),{duration:.9,scale:.5});state.shieldFX=fx.spawn('shieldIdle',vector(e.point),{duration:13,scale:.5})
   }
   if(e.type==='shieldHit'){floatDamage(e);if(sim.shield)fx.spawn('shieldHit',vector(sim.shield),{duration:.55,scale:.5});announce('统统加护抵挡了 '+e.amount+' 点伤害。')}
   if(e.type==='shieldEnd'){
    fx.stop(state.shieldFX);state.shieldFX=null;fx.spawn('shieldEnd',vector(e.point),{duration:1,scale:.5});if(state.shield){state.shield.parent?.remove(state.shield);state.shield.geometry.dispose();state.shield.material.dispose();state.shield=null}
   }
   if(e.type==='down')announce(e.targetId==='player'?'巫师将在 3 秒后恢复。':'木桩已击倒，3 秒后自动复原。')
  }
 }
 function screenPosition(point,height){projected.set(point.x,height,point.z).project(camera);return {x:(projected.x*.5+.5)*innerWidth,y:(-projected.y*.5+.5)*innerHeight,visible:projected.z>-1&&projected.z<1}}
 function updateUI(dt){
  const p=sim.player;$('damageTotal').textContent=sim.stats.damage;$('hitTotal').textContent=sim.stats.hits;$('blockedTotal').textContent=sim.stats.blocked;
  $('playerHealth').textContent=Math.ceil(p.hp)+' / '+p.maxHp;$('healthFill').style.width=(p.hp/p.maxHp*100)+'%';$('playerMana').textContent=sim.unlimited?'无限':p.mp.toFixed(1)+' / 10';
  [...$('manaPips').children].forEach((el,i)=>el.style.opacity=String(Math.max(.15,Math.min(1,p.mp-i))));
  $('shieldStatus').textContent=sim.shield?'护盾 '+Math.ceil(sim.shield.hp)+' / '+sim.shield.maxHp:'尚未施放护盾';
  $('summonStatus').textContent='石像士兵 '+sim.units.filter(u=>u.hp>0).length+' / '+stoneConfig.rules.limit;
  const cooling=sim.time<sim.castUntil||p.hp<=0;
  for(const b of $('spellHand').children)b.classList.toggle('is-cooling',cooling);
  $('castSpell').disabled=!state.selected||cooling||sim.paused;
  for(const target of sim.targets){
   const view=state.dummies.get(target.id);view.flash=Math.max(0,view.flash-dt);view.root.rotation.z=Math.sin(view.flash*40)*view.flash*.12;view.root.scale.y=target.hp>0?1:.16;
   for(const mat of view.materials)mat.emissive.setRGB(view.flash*.65,view.flash*.22,view.flash*.03);
   const pos=screenPosition(target,23);view.label.style.transform=`translate(${pos.x}px,${pos.y}px) translate(-50%,-100%)`;view.label.hidden=!pos.visible;view.label.querySelector('i').style.transform='scaleX('+target.hp/target.maxHp+')';view.label.querySelector('small').textContent=target.hp>0?target.hp+' / '+target.maxHp:'正在复原'
  }
  const active=new Set(sim.units.map(u=>u.id));for(const [id,label] of state.stoneLabels)if(!active.has(id)){label.remove();state.stoneLabels.delete(id);state.stoneGuards.delete(id)}
  for(const unit of sim.units){
   let label=state.stoneLabels.get(unit.id);if(!label){label=document.createElement('div');label.className='world-label stone-label';label.innerHTML='<span class="target-name"></span><div class="target-life"><i></i></div><small></small>';labels.append(label);state.stoneLabels.set(unit.id,label)}
   const pos=screenPosition(unit,22),guarding=sim.time<unit.tauntUntil;
   label.style.transform=`translate(${pos.x}px,${pos.y}px) translate(-50%,-100%)`;label.hidden=!pos.visible||unit.hp<=0;
   label.querySelector('span').textContent=unit.phase==='born'?'石像苏醒':guarding?'嘲讽 · 减伤 99%':'石像士兵';label.querySelector('i').style.transform='scaleX('+unit.hp/unit.maxHp+')';label.querySelector('small').textContent=Math.ceil(unit.hp)+' / '+unit.maxHp;
  }
   state.floaters=state.floaters.filter(f=>{f.age+=dt;if(f.age>1.15){f.el.remove();return false}const pos=screenPosition(f.point,17);f.el.style.transform=`translate(${pos.x+(innerWidth<640?28:44)}px,${pos.y-f.age*90}px) translate(-50%,-100%)`;f.el.style.opacity=String(Math.min(1,(1.15-f.age)*3));return true})
 }
 function render(now){
  const elapsed=Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
  if(state.ready){
   const dt=sim.paused?0:elapsed,old={x:sim.player.x,z:sim.player.z};
   const forward=new T.Vector3();camera.getWorldDirection(forward);forward.y=0;forward.normalize();const right=forward.clone().cross(new T.Vector3(0,1,0));
   const x=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));
   const input=right.multiplyScalar(x).addScaledVector(forward,z);sim.setMove(input.x,input.z);sim.advance(dt);consumeEvents();state.clock+=dt;
   const p=sim.player;state.actor.root.position.set(p.x,0,p.z);state.actor.root.rotation.y=p.angle;
   if(sim.time>=sim.castUntil)playAction(Math.hypot(p.x-old.x,p.z-old.z)>.001?'walk':'idle_battle_mz01',true);state.actor.mixer.update(dt);window.OutfitFX?.step(state.actor.effects,dt,Math.hypot(p.x-old.x,p.z-old.z)>.001);
   if(!sim.moveGoal)moveMarker.visible=false;
   for(const q of sim.projectiles){const view=state.projectiles.get(q.id);if(!view)continue;
    view.root.position.set(q.x,q.kind==='fire'?10+Math.sin(Math.min(1,q.remaining/130)*Math.PI)*12:10,q.z);view.root.rotation.y=Math.atan2(q.dx,q.dz);
    if(dt>0){view.history.unshift(view.root.position.clone());if(view.history.length>12)view.history.pop();view.trail.geometry.dispose();view.trail.geometry=new T.BufferGeometry().setFromPoints(view.history)}
   }
   if(state.shield){state.shield.material.uniforms.time.value=state.clock;state.shield.material.uniforms.health.value=sim.shield?sim.shield.hp/sim.shield.maxHp:0}
   stoneView.update(sim.units,dt);fx.update(dt);controls.update();updateAim();updateUI(dt)
  }else controls?.update();
  renderer.render(scene,camera)
 }
 function fail(error){console.error(error);state.ready=false;sim?.setPaused(true);$('duelLoading').hidden=false;$('loadingMessage').textContent=error.message||'训练场暂时未能打开';$('retryTraining').hidden=false}
 async function start(){
  try{
   const json=async path=>{const response=await fetch(path);if(!response.ok)throw Error('训练资源暂时无法读取：'+path);return response.json()};
   catalog=await json('duel/catalog.json');[cameraSource,stoneConfig]=await Promise.all([json(catalog.camera),json(catalog.stone)]);
   initRenderer();renderer.setAnimationLoop(now=>{try{render(now)}catch(error){fail(error)}});
   sim=new DuelCore.DuelSimulation(catalog.cards,stoneConfig.rules);fx=new NativeDuelFX(scene);stoneView=new DuelStoneView(scene,stoneConfig);
   let sex=ballroomStored('playerSex','male');if(!['male','female'].includes(sex))sex='male';$('playerSex').value=sex;
   await Promise.all([new T.GLTFLoader().loadAsync(catalog.scene).then(g=>{
    room=g.scene;
    // Native camera visibility is engine-managed. Cut the roof and camera-side
    // architectural shell; retain the platform, spectators and floor underneath.
    const ceiling=new T.Plane(new T.Vector3(0,-1,0),72),frontWall=new T.Plane(new T.Vector3(0,0,1),135);
    room.traverse(o=>{if(o.isMesh){const shell=/qiang|beimian|chuanghu/.test(o.name+' '+o.parent?.name+' '+o.userData.source);for(const m of [o.material].flat())m.clippingPlanes=shell?[ceiling,frontWall]:[ceiling]}});lighting.configure({sky:"indoor"},room,215);scene.add(room)
   }),fx.load(),stoneView.load(),loadActor(sex)]);
   sim.targets.forEach(makeDummy);state.ready=true;populateCards();bindInput();consumeEvents();resize();$('duelLoading').hidden=true;
   for(const id of ['pauseTraining','resetTraining','castSpell','moveMode'])$(id).disabled=false;
   // Read-only diagnostics are useful for a deterministic simulation regression and WebGL QA.
   window.duelTraining={get state(){return {ready:state.ready,selected:state.selected,paused:sim.paused,time:sim.time,player:{...sim.player},targets:sim.targets.map(t=>({...t})),units:sim.units.map(u=>({...u})),stats:{...sim.stats},projectiles:sim.projectiles.map(q=>({...q})),shield:sim.shield?{...sim.shield}:null,fx:fx.effects.length,particles:fx.particles.length,drawCalls:renderer.info.render.calls,camera:{name:cameraSource.name,fov:camera.fov,position:camera.position.toArray()}}},project:point=>screenPosition(point,0)};
  }catch(error){fail(error)}
 }
 addEventListener('pagehide',()=>{renderer?.setAnimationLoop(null);fx?.dispose();stoneView?.dispose();state.actor?.dispose();controls?.dispose();renderer?.dispose()},{once:true});
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 start();
})();
