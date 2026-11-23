// Build a face from the same skinned head, two eye meshes and eyebrow mesh used by the game.
const appearanceChoices=new Map();
async function componentTexture(key){
 const url=(location.protocol!=='file:'&&wearURLs[key])||await resource(key);
 const t=await new THREE.TextureLoader().loadAsync(url);t.flipY=false;t.encoding=THREE.sRGBEncoding;return t
}
function classifyBase(o){
 const path=o.name+' '+o.parent.name;
 if(path.includes('clothes'))return 3;if(path.includes('scarf'))return 4;
 const image=o.material.map?.name||'';
 return /hair/i.test(image)||/_2$/.test(o.name)?1:2
}
function retainLimbs(o){
 const geo=o.geometry,ii=geo.index;if(!ii)return;
 const pos=geo.attributes.position,indices=[];
 for(let j=0;j<ii.count;j+=3){
   const tri=[ii.getX(j),ii.getX(j+1),ii.getX(j+2)];
   if(tri.every(i=>pos.getY(i)<13.85))indices.push(...tri)
 }
 if(!indices.length)return;
 const copy=new THREE.SkinnedMesh(geo.clone(),o.material.clone());copy.name='基础手脚';copy.geometry.setIndex(indices);copy.bind(o.skeleton,o.bindMatrix);copy.frustumCulled=false;copy.visible=false;o.parent.add(copy);o.userData.limbs=copy
}
async function assembleFace(item,donor){
 const family=item.g.slice(0,item.g.lastIndexOf('/')),preset=item.g.split('/').pop().replace('.gim','');
 donor.traverse(o=>{if(!o.isMesh)return;o.userData.faceRole='skin';const i=o.morphTargetDictionary?.[preset];if(i!==undefined)o.morphTargetInfluences[i]=1});
 const parts=detailAssets.faces[family]||{};
 for(const [role,m] of Object.entries(parts)){
   if(!m)continue;const component=await readWear({m,t:[]});
   component.traverse(o=>{if(o.isMesh){o.userData.faceRole=role;if(role==='brow'){o.material.transparent=true;o.material.alphaTest=.1}}});donor.add(component)
 }
}
function defaultFace(){const stem=avatarSex==='female'?'female_body_02_01.gim':'male_body_01_03.gim';return wearItems.find(i=>i.s===2&&i.m&&i.g.endsWith(stem))}
async function faceAppearance(group){
 if(!group)return;const generation=(group.userData.colorVersion||0)+1;group.userData.colorVersion=generation;
 const eye=detailAssets.makeup[appearanceChoices.get(18)?.id],brow=detailAssets.makeup[appearanceChoices.get(26)?.id],pupil=detailAssets.makeup[appearanceChoices.get(22)?.id];
 const tasks=[];
 group.traverse(o=>{
   const role=o.userData.faceRole;if(!role||role==='skin')return;
   const mat=o.material;mat.userData.normalMapColor??=mat.color.clone();mat.userData.originalEye??=mat.map;
   if(role==='brow'){if(brow)mat.color.set(brow.color);else mat.color.copy(mat.userData.normalMapColor);return}
   const key=pupil?.tex,maskKey=pupil?.mask||detailAssets.eyes.eye_01_rs_01;
   tasks.push((async()=>{
     const base=key?await componentTexture(key):mat.userData.originalEye;
     let map=base;
     if((eye||pupil)&&maskKey){
       const mask=await componentTexture(maskKey);
       const canvas=document.createElement('canvas');canvas.width=base.image.width;canvas.height=base.image.height;
       const ctx=canvas.getContext('2d');ctx.drawImage(mask.image,0,0,canvas.width,canvas.height);const channels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
       ctx.drawImage(base.image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),data=pixels.data;
       const color=new THREE.Color(eye?.color||'#536a87').toArray(),colors=eye?.channels||[color,color.map(x=>x*.45),color.map(x=>Math.min(1,x*1.5)),color];
       for(let i=0;i<data.length;i+=4){
         const light=.35+.75*Math.max(data[i],data[i+1],data[i+2])/255;
         for(let ch=0;ch<3;ch++){
           const weight=channels[i+ch]/255;if(weight<.01)continue;
           for(let j=0;j<3;j++)data[i+j]=data[i+j]*(1-weight)+255*(colors[ch]||color)[j]*light*weight
         }
       }
       ctx.putImageData(pixels,0,0);map=new THREE.CanvasTexture(canvas);map.flipY=false;map.encoding=THREE.sRGBEncoding;mask.dispose();if(key)base.dispose()
     }
     if(generation!==group.userData.colorVersion){if(map!==mat.userData.originalEye)map.dispose();return}
     if(mat.map!==mat.userData.originalEye)mat.map?.dispose();mat.map=map;mat.color.set(0xffffff);
     mat.needsUpdate=true
   })())
 });await Promise.all(tasks)
}
async function hairAppearance(){
 const item=appearanceChoices.get(19),group=installed.get(1);
 const meshes=group?[]:baseParts.filter(([s])=>s===1).map(([,o])=>o);
 group?.traverse(o=>{if(o.isMesh)meshes.push(o)});
 for(const o of meshes){
   const mat=o.material;mat.userData.baseHair??=mat.map;
   const key=hairMasks[group?.userData.gim?.split('/').slice(0,-1).join('/')]?.[0];
   const generation=(mat.userData.dyeVersion||0)+1;mat.userData.dyeVersion=generation;
   const neutral=item&&key?await componentTexture(key):mat.userData.baseHair;
   if(generation!==mat.userData.dyeVersion){if(key&&item)neutral.dispose();continue}
   if(mat.map!==mat.userData.baseHair)mat.map?.dispose();mat.map=neutral;
   if(item){const rgb=new THREE.Color(item.color).toArray().map(x=>x.toFixed(6)).join(',');
     mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat hairL=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));diffuseColor.rgb=vec3('+rgb+')*(0.25+1.35*hairL);')};mat.customProgramCacheKey=()=>item.color
   }else{mat.onBeforeCompile=()=>{};mat.customProgramCacheKey=()=>''}mat.needsUpdate=true
 }
}
async function applyChoice(slot,item){
 if(item)appearanceChoices.set(slot,item);else appearanceChoices.delete(slot);
 if(slot===19)return hairAppearance();
 if(!installed.has(2)&&item){const f=defaultFace();if(f)await setSlot(2,f)}
 return faceAppearance(installed.get(2))
}
async function wandEffects(item,donor){
 for(const path of item.effects||[]){
   let anchor=donor;const socket=item.effectSockets?.[path];
   if(socket){const parent=donor.getObjectByName(socket[0])||donor;anchor=new THREE.Group();anchor.matrix.fromArray(socket[1]).decompose(anchor.position,anchor.quaternion,anchor.scale);parent.add(anchor)}
   for(const layer of detailAssets.fx[path]||[]){
     if(layer.shader){donor.traverse(o=>{if(o.isMesh&&o.material?.emissive)o.userData.colorTrack={frames:layer.shader,life:Math.max(.1,layer.life||1)}});continue}
     let obj;
     if(layer.t){const map=await componentTexture(layer.t),[,r,g,b]=layer.c;const mat=new THREE.SpriteMaterial({map,color:new THREE.Color(r/255,g/255,b/255),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});obj=new THREE.Sprite(mat);obj.scale.setScalar(.7);obj.userData.pulse=layer.life||1}
     if(layer.m){obj=await readWear({m:layer.m,t:[]});obj.traverse(o=>{if(o.isMesh){o.material.transparent=true;o.material.depthWrite=false;o.material.blending=THREE.AdditiveBlending;o.material.opacity=.6}})}
     if(obj){obj.position.fromArray(layer.pos);anchor.add(obj)}
   }
 }
}
async function prepareWandAction(name){
 if(!name||actions[name])return;
 const key=window.wandActions?.[avatarSex]?.[name];if(!key)return;
 const owner=model,clip=await loadPetAction(owner,key);
 if(owner===model&&clip)actions[name]=mixer.clipAction(clip)
}
id('wandDemo').onclick=async()=>{
 const group=installed.get(101),item=group?.userData.item;if(!item||chosen?.id!==item.id)return;
 await prepareWandAction(item.salute);if(installed.get(101)!==group)return;
 const action=actions[item.salute];
 if(action){
   playMovement(item.salute);action.setLoop(THREE.LoopOnce,1).reset().play();const current=mixer;
   const finish=e=>{if(e.action!==action)return;current.removeEventListener('finished',finish);if(current===mixer&&motion===item.salute)playMovement('idle')};
   current.addEventListener('finished',finish)
 }
 if(item.attack){const burst=new THREE.Group();burst.position.y=4;group.add(burst);
   await wandEffects({effects:[item.attack]},burst);setTimeout(()=>{burst.removeFromParent();freeRoom(burst)},1400)}
};
