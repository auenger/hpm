import {loadCastleModels} from './load-castle-models.js';
import {castleLighting} from './castle-lighting.js';
import {indexGround} from './castle-ground.js';
import {dialoguePlayer} from './dialogue-player.js';
import {streetPerformance,cameraHand} from './alley-sweets-pose.js';

import {impactTime,wateryEyes} from './alley-sweets-eyes.js';

const T=THREE, el=id=>document.getElementById(id);
const street='/release-build/native-locations/', sweet='/editable/models/model/monster/bangbangtang/bangbangtang.glb';
async function asset(url){
  const res=await fetch(url);
  if(!res.ok)throw Error('无法载入 '+url);
  return url.endsWith('.bin')?res.arrayBuffer():res.json();
}
async function start(){
  const stage=el('stage'),audio=el('audio'),status=el('loading');
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputEncoding=T.sRGBEncoding;stage.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,27/40,.08,6000),loader=new T.GLTFLoader();
  scene.background=new T.Color(0x313441);scene.fog=new T.FogExp2(0x49434c,.0018);scene.add(camera);
  const [map,places,walk,take,witch,candy,lamp,table,goods]=await Promise.all([
    asset(street+'diagon-alley.json'),asset('/local/native-locations.json'),asset(street+'diagon-alley.bin'),asset('/local/alley-sweets/take.json'),
    createBallroomAvatar('female',false,{outfit:{1:'10450090',3:'1045375101',4:'10424026',11:'10454080'},faceItems:['10422027','10542032','10532003'],hairColor:'#44312e'}),
    loader.loadAsync(sweet),loader.loadAsync('/local/selfie/streetlamp.glb'),
    loader.loadAsync('/release-build/local-scene-props/6718aec45a4a3990.glb'),loader.loadAsync('/release-build/local-scene-props/c0a05882c81e8e23.glb')
  ]);
  const place=places.find(p=>p.id==='diagon-alley'),ground=indexGround(new Float32Array(walk),-Infinity);
  const light=await castleLighting(scene,renderer,'night',map.lighting,street,{...place,theme:{sky:'night'}},map.spawn);
  const loaded=await loadCastleModels({scene,loader,groups:map.groups,base:street,place,time:'night',lighting:light,onProgress:n=>{status.textContent='正在点亮对角巷 · '+n}});
  if(loaded.failed)throw Error('街景模型载入不完整');
  for(const part of scene.children){
    if(!part.isMesh||!part.material?.color)continue;
    part.material.color.multiply(new T.Color(.32,.37,.48));
    if(part.material.lightMap)part.material.lightMapIntensity*=.55;
    if(/chuanghu/.test(part.material.name)&&part.material.emissive){
      part.material.emissiveMap=part.material.map;part.material.emissive.setHex(0xffaf62);part.material.emissiveIntensity=1.25;
    }
  }
  const set=new T.Group();scene.add(set);
  set.position.set(-23,ground(-23,-242,-18),-242);set.rotation.y=-1.43;
  const act=streetPerformance(witch),hand=cameraHand(witch),eyesAfterBump=await wateryEyes(witch);
  set.add(witch.root);witch.setEffectsEnabled(false);
  const post=lamp.scene;post.position.set(3.50,0,.36);set.add(post);
  // The shop's outdoor display uses the counter and sweets from the native candy set.
  function display(model,x,y,z,width){
    const root=model.scene,box=new T.Box3().setFromObject(root),centre=box.getCenter(new T.Vector3()),scale=width/(box.max.x-box.min.x);
    root.scale.setScalar(scale);root.position.set(x-centre.x*scale,y-box.min.y*scale,z-centre.z*scale);set.add(root);
    return (box.max.y-box.min.y)*scale;
  }
  const counter=display(table,-5.6,.12,-9.5,12.4);
  display(goods,-5.6,counter+.12,-9.5,10.8);
  const golden=new T.PointLight(0xffc381,1.55,50,1);golden.position.set(3.35,20,1.15);set.add(golden);
  const soft=new T.DirectionalLight(0xffd6b2,.72);soft.position.set(-10,22,15);soft.target=witch.root;set.add(soft);
  const fill=new T.HemisphereLight(0xffe1cc,0x987a90,.21);scene.add(fill);
  // This sweet belongs to the photographer. Its centre follows the reference
  // foreground independently of the actress and of the streetlamp.
  const grip=new T.Group();camera.add(grip);
  const sweetModel=candy.scene,sweetBounds=new T.Box3().setFromObject(sweetModel),sweetHeight=sweetBounds.max.y-sweetBounds.min.y;
  sweetModel.scale.setScalar(1.40/sweetHeight);
  sweetModel.position.set(0,-1.40*.72,0);grip.add(sweetModel);
  if(hand){hand.scale.setScalar(.62);hand.rotation.set(.10,-.39,2.65);hand.position.set(-.42,-1.05,-.13);grip.add(hand);
    const wrist=hand.position.clone(),end=new T.Vector3(-1.36,-4.8,.63),axis=wrist.clone().sub(end);
    const wool=new T.MeshStandardMaterial({color:0x353341,roughness:.96});
    const sleeve=new T.Mesh(new T.CylinderGeometry(.18,.45,axis.length(),14),wool);
    sleeve.position.copy(wrist).lerp(end,.5);sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());grip.add(sleeve);
  }
  const focus=new T.Vector3(),eyes=new T.Vector3(),offset=new T.Vector3(),sample=[];
  const lerp=T.MathUtils.lerp,lip=new T.Vector3(),sweetTarget=new T.Vector3();
  const mouth=witch.rig.get('lips_bone_002')[0];
  const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2)),smooth=T.MathUtils.smootherstep;
  const seek=el('seek'),clock=el('clock');
  function render(){
    const t=audio.currentTime,pos=Math.min(t*take.fps,take.samples.length-1);
    const i=Math.floor(pos),a=take.samples[i],b=take.samples[Math.min(i+1,take.samples.length-1)];
    a.forEach((x,k)=>{sample[k]=T.MathUtils.lerp(x,b[k],pos-i)});
    const cx=sample[10],cy=sample[11];
    const left=smooth(t,.55,1.84)*(1-smooth(t,2.04,2.93));
    const right=smooth(t,2.07,impactTime)*(1-smooth(t,impactTime,4.22));
    const recoil=smooth(t,impactTime,3.65)*(1-smooth(t,3.69,4.23));
    const retreat=1-(1-T.MathUtils.clamp((t-impactTime)/.15,0,1))**3;
    const authored=1-smooth(t,3.85,4.62);
    // The candy leads the turn. The planted waist and the bending torso have
    // distinct paths so the audience can see her reach before she changes sides.
    witch.root.position.set(-.52-1.40*retreat-.13*smooth(t,3.65,4.22)-.28*left+.504*right-.32*recoil,
      -.13*left-.18*recoil,.62*(1-smooth(t,3.46,4.32)));
    witch.root.rotation.y=.03-.14*left+.11*right;
    act(t,sample,left,right,recoil);eyesAfterBump(t);set.updateMatrixWorld(true);
    // Ease once into the reaction close-up. Both camera marks are fixed in
    // street space, independent of the actor's head and the source handheld take.
    const settle=smooth(t,impactTime+.18,impactTime+1.25);
    const u=lerp(.53,.48,settle),h=lerp(.36,.345,settle);
    camera.rotation.set(lerp(-.14,-.16,settle),set.rotation.y+.055*(1-settle),0,'YXZ');
    const depth=2.98/(2*tan*lerp(.224,.273,settle));
    set.localToWorld(eyes.set(lerp(.02-.78*left,-2.05,settle),16.12,1.22));
    offset.set((u-.5)*2*depth*tan*camera.aspect,(.5-h)*2*depth*tan,-depth);
    camera.position.copy(eyes).sub(offset.applyQuaternion(camera.quaternion));
    camera.updateMatrixWorld(true);
    const reach=5.25+.55*smooth(t,4.1,5.2);
    grip.position.set((cx-.5)*2*reach*tan*camera.aspect,(.5-cy)*2*reach*tan,-reach);
    if(authored>0){
      const lure=smooth(t,.18,1.17),sweep=smooth(t,1.98,3.16);
      const sx=.52-.32*lure+.64*sweep,sy=.63-.12*lure+.16*sweep;
      sweetTarget.set((sx-.5)*2*reach*tan*camera.aspect,(.5-sy)*2*reach*tan,-reach);
      // Let the near edge of the sweet nearly meet the open lips in 3D.
      // Pull it away before the actress commits to the rightward motion.
      const nearBite=smooth(t,.97,1.76)*(1-smooth(t,1.91,2.29));
      mouth.getWorldPosition(lip);camera.worldToLocal(lip);
      lip.x-=.40;lip.y+=.025;lip.z+=.47;
      sweetTarget.lerp(lip,nearBite);
      grip.position.lerp(sweetTarget,authored);
    }
    grip.rotation.set(-.14+.06*Math.sin(t*2.1),.22*Math.sin(.7*t),-.28-.12*Math.sin(1.5*t));
    witch.root.getWorldPosition(focus);focus.y+=12;light.update(focus);renderer.render(scene,camera);
    seek.value=t;clock.value='0:'+String(Math.floor(t)).padStart(2,'0')+' / 0:15';
  }
  await dialoguePlayer({renderer,camera,stage,audio,status,render});
}
start().catch(e=>{console.error(e);el('loading').hidden=false;el('loading').textContent='无法打开对角巷 · '+e.message});
