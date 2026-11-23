const houses={gelanfenduo:'格兰芬多',heqipaqi:'赫奇帕奇',lawenkelao:'拉文克劳',silaitelin:'斯莱特林'};
const store={get(k,f){try{return JSON.parse(localStorage.getItem('hpm.'+k))??f}catch{return f}},set(k,v){try{localStorage.setItem('hpm.'+k,JSON.stringify(v))}catch{}}};
let activeRoom,roomGeneration=0,avatarSex='male',actions={},motion='',walkingGoal=null;
let route=[];
const pressed=new Set(), upAxis=new THREE.Vector3(0,1,0);
function freeRoom(room){const geometries=new Set(),materials=new Set(),textures=new Set();room.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const t of o.userData.decalMaps||[])textures.add(t);for(const m of [].concat(o.material||[])){materials.add(m);if(m.map)textures.add(m.map);for(const key of ['appearanceBase','baseHair'])if(m.userData[key])textures.add(m.userData[key])}});for(const v of [...textures,...materials,...geometries])v.dispose()}
function selectRoom(house){
 window.saveRoomPose?.();const token=++roomGeneration;
 id('house').value=house;id('roomState').textContent='正在打开寝室…';
 window.syncHousePicker?.();
 const script=document.createElement('script');
 const show=g=>{
   if(token!==roomGeneration){freeRoom(g.scene);return}
   if(activeRoom){scene.remove(activeRoom);freeRoom(activeRoom)}
   activeRoom=g.scene;activeRoom.traverse(o=>{if(o.isMesh)o.receiveShadow=true});activeRoom.name=house;scene.add(activeRoom);document.body.classList.add('inRoom');
   scene.background=new THREE.Color(0x574a3d);store.set('house',house);
   id('roomState').textContent='';id('roomGLB').href='editable/dorms/'+house+'.glb';window.restoreRoomView?.();window.resumeSession?.()
 };
 const failed=()=>{if(token===roomGeneration)id('roomState').textContent='场景读取失败'};
 if(location.protocol!=='file:'){loader.load('editable/dorms/'+house+'.glb',show,undefined,failed);return}
 const load=raw=>loader.parse(Uint8Array.from(atob(raw),v=>v.charCodeAt(0)).buffer,'',show,failed);
 const callback=(key,raw)=>{if(key===house&&token===roomGeneration)load(raw)};
 window.deliverRoom=callback;script.src='editable/dorms/'+house+'.js';script.onload=()=>script.remove();script.onerror=()=>{if(token===roomGeneration)id('roomState').textContent='场景文件读取失败'};document.head.append(script)
}
function frameAvatar(){
 if(!model||!activeRoom)return;
 const dressing=document.body.classList.contains('dressing');
 controls.target.copy(model.position).add(new THREE.Vector3(0,10,0));camera.position.copy(controls.target).add(new THREE.Vector3(dressing?-12:-14,dressing?3:5,dressing?-29:-36));
 controls.minDistance=12;controls.maxDistance=49;controls.maxPolarAngle=Math.PI*.52;controls.enablePan=false;controls.update()
}
function avatarReady(g,sex){
 window.cancelManualMotion?.();actions={};motion='';avatarSex=sex||'';walkingGoal=null;pressed.clear();
 if(!id('motionsPanel').hidden)window.showNativeMotions?.();
 if(sex){store.set('playerSex',sex);model.position.set(40,0,-30);model.rotation.y=Math.atan2(-14,-36);model.traverse(o=>{if(o.isMesh)o.castShadow=true});mixer.stopAllAction();for(const clip of g.animations)actions[clip.name]=mixer.clipAction(clip);playMovement('idle');restoreRoomView();window.restoreWardrobe?.();window.resumeSession?.();if(window.mirrorPending){window.mirrorPending=false;window.openMirror?.()}}
}
function playMovement(next){if(next===motion||!actions[next])return;actions[motion]?.fadeOut(.16);actions[next].reset().fadeIn(.16).play();motion=next}
function moveAvatar(dt){
 if(!model||!avatarSex||!activeRoom||!playing||id('panel').open||id('studentBook')?.open||document.body.classList.contains('dressing'))return;
 const x=Number(pressed.has('d')||pressed.has('arrowright'))-Number(pressed.has('a')||pressed.has('arrowleft'));
 const z=Number(pressed.has('w')||pressed.has('arrowup'))-Number(pressed.has('s')||pressed.has('arrowdown'));
 const direction=new THREE.Vector3();camera.getWorldDirection(direction);direction.y=0;direction.normalize();
 const delta=direction.clone().cross(upAxis).multiplyScalar(x).addScaledVector(direction,z);
 if(x||z){walkingGoal=null;route=[]}
 if(walkingGoal){delta.subVectors(walkingGoal,model.position);delta.y=0;if(delta.length()<.25){walkingGoal=route.shift()||null;delta.setScalar(0)}}
 if(delta.lengthSq()<.001){if(!window.manualMotionActive?.())playMovement('idle');return}
 if(window.cancelManualMotion)window.cancelManualMotion();
 const running=pressed.has('shift');playMovement(running?'run':'walk');delta.normalize();model.rotation.y=Math.atan2(delta.x,delta.z);
 const old=model.position.clone();model.position.addScaledVector(delta,Math.min(dt*(running?18:9),walkingGoal?old.distanceTo(walkingGoal):Infinity));
 if(floorIndex(model.position.x,model.position.z)<0){if(floorIndex(old.x,model.position.z)>=0)model.position.x=old.x;else if(floorIndex(model.position.x,old.z)>=0)model.position.z=old.z;else model.position.copy(old)}
 const applied=model.position.clone().sub(old);camera.position.add(applied);controls.target.add(applied);
}
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
 const key=e.key.toLowerCase();if(type==='keyup'){pressed.delete(key);return}
 if(e.target.matches('input,select,textarea')||id('panel').open||id('studentBook')?.open||document.body.classList.contains('dressing'))return;
 if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(key)){e.preventDefault();pressed.add(key)}
});
window.addEventListener('blur',()=>{pressed.clear();walkingGoal=null});
let pointer;
stage.addEventListener('pointerdown',e=>pointer=[e.clientX,e.clientY]);stage.addEventListener('pointerup',e=>{
 if(!pointer||!model||!avatarSex||!activeRoom||document.body.classList.contains('dressing')||Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])>5)return;
 const rect=stage.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
 const hit=ray.ray.intersectPlane(new THREE.Plane(upAxis,0),new THREE.Vector3());if(hit){route=floorRoute(model.position,hit);walkingGoal=route.shift()||null}
});
id('house').onchange=e=>selectRoom(e.target.value);
const savedHouse=store.get('house','gelanfenduo');selectRoom(houses[savedHouse]?savedHouse:'gelanfenduo');
// Nearby bed frames can fill the third-person camera when it orbits into the neighbouring bed.
const cameraRay=new THREE.Raycaster(),lastCamera=new THREE.Vector3(Infinity,0,0),lastFocus=new THREE.Vector3();
let occlusionRoom,occluders=[],cutAway=[];
function updateRoomView(){
 if(!activeRoom||!model||!avatarSex)return;
 if(activeRoom===occlusionRoom&&lastCamera.distanceToSquared(camera.position)<.001&&lastFocus.distanceToSquared(model.position)<.001)return;
 if(occlusionRoom!==activeRoom){
   occlusionRoom=activeRoom;occluders=[];cutAway=[];
   activeRoom.traverse(o=>{if(o.isMesh&&/chuangjia|chaungpu_veil|chuangpu_veil|public|_obj[14]/i.test(o.name+' '+o.parent.name))occluders.push(o)})
 }
 for(const o of cutAway)o.visible=true;cutAway=[];
 lastCamera.copy(camera.position);lastFocus.copy(model.position);scene.updateMatrixWorld(true);
 for(const y of [2,9,17]){
   const direction=model.position.clone().add(new THREE.Vector3(0,y,0)).sub(camera.position);cameraRay.far=direction.length()-2;
   cameraRay.set(camera.position,direction.normalize());
   for(const h of cameraRay.intersectObjects(occluders,false))if(h.object.visible){h.object.visible=false;cutAway.push(h.object)}
 }
}
