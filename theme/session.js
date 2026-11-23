// The dorm camera and the wardrobe camera are separate. Keep one dorm position per house.
let sessionResumed=false;
function vector3(v){return Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)}
function cameraSnapshot(){return {eye:camera.position.toArray(),target:controls.target.toArray()}}
function applyCameraSnapshot(view){
 if(!vector3(view?.eye)||!vector3(view.target))return;
 controls.target.fromArray(view.target);camera.position.fromArray(view.eye);controls.update()
}
function saveRoomPose(){
 if(!sessionResumed||!activeRoom||!avatarSex||!model||!id('mirror').hidden)return;
 store.set('room.'+activeRoom.name,{position:model.position.toArray(),yaw:model.rotation.y,camera:cameraSnapshot()})
}
function restoreRoomView(){
 if(!activeRoom||!model||!avatarSex)return;
 const saved=store.get('room.'+activeRoom.name,null),pos=saved?.position;
 const valid=vector3(pos)&&floorIndex(pos[0],pos[2])>=0;
 if(valid){model.position.fromArray(pos);model.rotation.y=Number.isFinite(saved.yaw)?saved.yaw:0}
 else{model.position.set(40,0,-30);model.rotation.y=Math.atan2(-14,-36)}
 frameAvatar();if(valid)applyCameraSnapshot(saved.camera)
}
function saveMirrorState(){
 if(!sessionResumed||!model||!avatarSex||id('mirror').hidden)return;
 store.set('mirror',{sex:avatarSex,category,group:wardrobeGroup,family:faceFamilyFilter,search:id('wardSearch').value,chosen:chosen?.id,reference:referencePieces.length>0,scroll:id('wardList').scrollTop,camera:cameraSnapshot()})
}
function resumeSession(){
 if(sessionResumed||!activeRoom||!model||!avatarSex)return;
 sessionResumed=true;const saved=store.get('mirror',null);
 if(saved?.sex===avatarSex)openMirror(saved);
 else if(new URLSearchParams(location.search).get('look')==='wardrobe')openMirror();
 else if(new URLSearchParams(location.search).get('look')==='reference'){openMirror();previewReference()}
 if(new URLSearchParams(location.search).has('look')){const url=new URL(location.href);url.searchParams.delete('look');history.replaceState(null,'',url)}
}
function flushSession(){
 if(!sessionResumed)return;
 if(id('mirror').hidden)saveRoomPose();else saveMirrorState()
}
let saveTimer;
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(flushSession,260)}
controls?.addEventListener('change',scheduleSave);
id('mirror').addEventListener('click',scheduleSave);id('wardSearch').addEventListener('input',scheduleSave);id('wardList').addEventListener('scroll',scheduleSave);
window.addEventListener('keyup',scheduleSave);window.addEventListener('pagehide',flushSession);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushSession()});
