import {danceClip} from './tracked-dance.js';
import {loadCastleModels} from './load-castle-models.js';
import {castleLighting} from './castle-lighting.js';
import {indexGround} from './castle-ground.js';
import {riderAction} from './castle-rider.js';

const T=THREE, el=id=>document.getElementById(id);
const audio=el('audio'), status=el('loading');
const folder='/local/selfie/', street='/release-build/native-locations/';
async function read(url,binary=false){
  const res=await fetch(url);
  if(!res.ok)throw Error('无法读取 '+url.split('/').pop());
  return binary?res.arrayBuffer():res.json();
}
function contactShadows(scene,actor,ground){
  const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
  const ctx=stamp.getContext('2d'),gradient=ctx.createRadialGradient(32,32,1,32,32,32);
  gradient.addColorStop(0,'rgba(24,13,18,.55)');gradient.addColorStop(.45,'rgba(24,13,18,.3)');gradient.addColorStop(1,'rgba(24,13,18,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(stamp),point=new T.Vector3();
  const contacts=[['l_toe0',3.4,4.6],['r_toe0',3.4,4.6],['spine',7,6],['spine1',6,6],['head',5,5]].map(([name,width,length])=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(width,length),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    mesh.rotation.x=-Math.PI/2;scene.add(mesh);
    return {bone:actor.rig.get('bip001_'+name)[0],mesh};
  });
  return ()=>{
    for(const {bone,mesh} of contacts){
      bone.getWorldPosition(point);
      const y=ground(point.x,point.z,point.y+1),lift=Math.max(0,point.y-y);
      mesh.visible=Number.isFinite(y)&&lift<5;
      if(mesh.visible){mesh.position.set(point.x,y+.035,point.z);mesh.material.opacity=.86/(1+lift*.55)}
    }
  };
}
async function start(){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputEncoding=T.sRGBEncoding;
  const stage=el('stage');stage.append(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color(0x253449);scene.fog=new T.FogExp2(0x253449,.00045);
  const camera=new T.PerspectiveCamera(52,26/15,.15,7000);
  const resize=()=>{if(!stage.clientWidth||!stage.clientHeight)return;
    camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight,false);
    renderer.render(scene,camera)};
  new ResizeObserver(resize).observe(stage);resize();
  const [location,places,groundBytes,meta,binary,arm,rider]=await Promise.all([
    read(street+'diagon-alley.json'),read('/local/native-locations.json'),read(street+'diagon-alley.bin',true),
    read(folder+'dance.json'),read(folder+'dance.bin',true),read(folder+'camera-arm.json'),read('/release-build/castle/male-rider.json')
  ]);
  const place=places.find(row=>row.id==='diagon-alley');
  const ground=indexGround(new Float32Array(groundBytes),-Infinity);
  const lighting=await castleLighting(scene,renderer,'night',location.lighting,street,place,location.spawn);
  const clothes=new Map(wearItems.map(item=>[item.id,item]));
  function costume(dress,hair){return {looks:[{dress:clothes.get(dress),hair:clothes.get(hair)}]}}
  const [models,male,female,lamp]=await Promise.all([
    loadCastleModels({scene,loader:new T.GLTFLoader(),groups:location.groups,base:street,place,time:'night',lighting,
      onProgress:n=>{status.textContent='正在布置夜市 · '+n+' 个节点'}}),
    createBallroomAvatar('male',true,costume('10455948','10450101')),createBallroomAvatar('female',true,costume('10455204','10450102')),
    new T.GLTFLoader().loadAsync(folder+'streetlamp.glb')
  ]);
  if(models.failed)throw Error('部分街景未能载入，请刷新重试');
  const set=new T.Group();set.rotation.y=Math.PI;scene.add(set);
  // The lamp stays on the street as the selfie camera passes it. The dancer's
  // last planted step is relative to its base, independent of the camera.
  const post=lamp.scene;
  post.position.set(-96.8,ground(-96.8,-290,-36),-290);
  scene.add(post);
  const planted=new T.Vector3(post.position.x+4.8,0,post.position.z-9);
  for(const actor of [male,female]){
    actor.setEffectsEnabled(false);SceneLighting.mark(actor.root);set.add(actor.root);
  }
  male.root.rotation.y=.22;female.root.rotation.y=-.16;
  const warm=new T.DirectionalLight(0xffddbd,.9);warm.position.set(-60,15,-365);warm.target=set;scene.add(warm);
  riderAction(male,'自拍行走',rider.motions.walk).play();
  const dance=female.mixer.clipAction(danceClip(meta,binary,'街头跟舞'));dance.clampWhenFinished=true;dance.setLoop(T.LoopOnce,1).play();
  const grip=Object.entries(arm).map(([key,tr])=>[male.rig.get(key)?.[0],tr]).filter(([bone])=>bone);
  const focus=new T.Vector3(),eye=new T.Vector3(),gaze=new T.Vector3(),duration=meta.frames/meta.fps;
  const updateContacts=contactShadows(scene,female,ground);
  // Both actors and the camera travel along the same surveyed street centreline.
  function frame(time){
    set.position.set(-85,0,-238-time*4.1);
    const f=Math.min(time*meta.fps,meta.frames-1),i=Math.floor(f),w=f-i;
    const a=meta.path[i],b=meta.path[Math.min(i+1,meta.frames-1)];
    const depth=T.MathUtils.lerp(a[1],b[1],w),screenX=T.MathUtils.lerp(a[0],b[0],w);
    const lens=8, bob=Math.sin(time*6.8)*.075;
    male.root.position.set(-2.3,ground(set.position.x+2.3,set.position.z,-36),0);
    male.mixer.setTime(time*.87);
    for(const [bone,tr] of grip){bone.position.fromArray(tr);bone.quaternion.fromArray(tr,3)}
    const plant=T.MathUtils.smoothstep(time,16.95,17.55);
    const fall=T.MathUtils.smoothstep(time,17.35,18.00);
    const reaction=T.MathUtils.smoothstep(time,16.85,18.02);
    const sway=(screenX-.65)*1.38+.65;
    const trackedX=(sway-.5)*2*depth*Math.tan(T.MathUtils.degToRad(26))*camera.aspect;
    const x=T.MathUtils.lerp(trackedX,set.position.x-planted.x,plant);
    const z=T.MathUtils.lerp(lens-depth,set.position.z-planted.z,plant);
    female.root.rotation.x=.16*Math.sin(plant*Math.PI)-1.68*fall;
    female.root.rotation.z=-.92*fall;
    female.root.position.set(x,ground(set.position.x-x,set.position.z-z,-36)+.48*fall,z);
    dance.time=Math.min(time,duration-.0001);dance.paused=true;female.mixer.update(0);
    set.updateMatrixWorld(true);
    updateContacts();
    const eyeHeight=male.root.position.y+16.15+bob;
    set.localToWorld(eye.set(.05*Math.sin(time*3.4),eyeHeight,lens+2.4*reaction));
    set.localToWorld(gaze.set(.045*Math.sin(time*3.4)+.85*reaction,eyeHeight-1.95-1.6*reaction,lens-10));
    camera.position.copy(eye);camera.lookAt(gaze);
    female.root.getWorldPosition(focus);focus.y+=8;lighting.update(focus);
    renderer.render(scene,camera);
  }
  function update(){
    const t=Math.min(duration,audio.currentTime);frame(t);
    el('seek').value=t;el('clock').value='0:'+String(Math.floor(t)).padStart(2,'0')+' / 0:18';
  }
  async function play(){if(audio.ended||audio.currentTime>=duration-.001)audio.currentTime=0;
    try{await audio.play()}catch{status.hidden=false;status.textContent='原声未能播放，请再次点击播放或刷新重试'}}
  el('play').onclick=()=>audio.paused?play():audio.pause();
  el('restart').onclick=()=>{audio.currentTime=0;play()};
  el('sound').onclick=()=>{audio.muted=!audio.muted;el('sound').setAttribute('aria-pressed',String(audio.muted));el('sound').textContent=audio.muted?'开启声音':'静音'};
  el('seek').max=duration;
  el('seek').oninput=()=>{audio.currentTime=Number(el('seek').value);update()};
  audio.addEventListener('play',()=>{el('play').textContent='暂停';status.hidden=true;renderer.setAnimationLoop(update)});
  function stop(){renderer.setAnimationLoop(null);el('play').textContent=audio.ended?'再看一次':'播放';update()}
  for(const event of ['ended','pause'])audio.addEventListener(event,stop);
  audio.addEventListener('seeked',update);
  window.addEventListener('pagehide',()=>audio.pause());
  if(audio.readyState<1)await new Promise((resolve,reject)=>{
    if(audio.error)return reject(Error('原声音频读取失败'));
    audio.addEventListener('loadedmetadata',resolve,{once:true});audio.addEventListener('error',()=>reject(Error('原声音频读取失败')),{once:true})});
  for(const id of ['play','restart','seek'])el(id).disabled=false;
  update();status.hidden=true;
}
start().catch(e=>{console.error(e);status.hidden=false;status.textContent='无法打开动作场景 · '+e.message});
