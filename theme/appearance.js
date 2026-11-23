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
 const family=item.faceFamily||item.g.slice(0,item.g.lastIndexOf('/')),spec=faceSpec(item);
 donor.userData.item=item;
 donor.traverse(o=>{if(o.isMesh){o.userData.faceRole='skin';o.userData.faceShader=spec?.skin||{}}});
 const parts=spec?.parts||detailAssets.faces[family]||{};
 for(const [role,value] of Object.entries(parts)){
   const part=typeof value==='string'?{m:value,t:[]}:value;if(!part.m)continue;
   const component=await readWear({m:part.m,t:part.t||[]});
   component.traverse(o=>{if(o.isMesh){o.userData.faceRole=role;o.userData.faceShader=part.shader||{};if(role==='brow'){o.material.transparent=true;o.material.alphaTest=.05;o.material.depthWrite=false}}});donor.add(component)
 }
 if(item.faceShape){const shape=await resource(item.faceShape);donor.traverse(o=>reshapeFace(o,shape))}
 else{const preset=item.g.split('/').pop().replace('.gim','');donor.traverse(o=>{const i=o.morphTargetDictionary?.[preset];if(i!==undefined)o.morphTargetInfluences[i]=1})}
}
function defaultFace(){const stem=avatarSex==='female'?'female_body_02_01.gim':'male_body_01_03.gim';return wearItems.find(i=>i.s===2&&i.m&&i.g.endsWith(stem))}
async function faceAppearance(group){
 if(!group)return;const generation=(group.userData.colorVersion||0)+1;group.userData.colorVersion=generation;
 const pupil=window.faceRuntime?.makeup[appearanceChoices.get(22)?.id]?.mask;
 const jobs=[];
 group.traverse(o=>{
   const role=o.userData.faceRole;if(!role)return;
   const mat=o.material,native=o.userData.faceShader||{};mat.userData.appearanceBase??=mat.map;
   jobs.push((async()=>{
     const settings=role==='brow'?choiceTint(26):(choiceTint(18)||(pupil?faceRuntime.makeup[avatarSex==='female'?'10542001':'10541001']?.tint:null));
     let base=mat.userData.appearanceBase?.image,result=base;if(!base)return;
     if(role==='skin'){
       const skin=window.faceRuntime?.makeup[appearanceChoices.get(21)?.id]?.skin;
       const key=native.BaseFaceColorTintMap;
       if(skin&&key){
         const mask=await nativeImage(key),{canvas,ctx,pixels}=imagePixels(base),data=pixels.data;
         const sample=imagePixels(mask,canvas.width,canvas.height).pixels.data;
         for(let i=0;i<data.length;i+=4)if(sample[i+3])for(let c=0;c<3;c++){
           const value=(sample[i+c]/255)**(skin.BaseFaceMapPower??1)*(skin.BaseFaceMapBright??1)*(skin.BaseFaceMapTintColor?.[c]??1);
           data[i+c]=255*THREE.MathUtils.clamp((value-.5)*(skin.BaseFaceMapContrast??1)+.5,0,1)
         }
         ctx.putImageData(pixels,0,0);result=canvas
       }
     }else{
       const textureKey=role==='brow'?native.Tex0:pupil?.Tex0||native.Tex0;
       if(textureKey)base=await nativeImage(textureKey);result=base;
       const maskKey=role==='brow'?native.RGBAMaskTex:pupil?.RGBAMaskTex||native.RGBAMaskTex||detailAssets.eyes.eye_01_rs_01;
       const maskData=role==='brow'?native.RGBAMaskData:pupil?.RGBAMaskData||native.RGBAMaskData;
       if(settings&&(maskData||maskKey))result=tintNativeImage(base,maskData?await nativeMask(maskData):await nativeImage(maskKey),{...native,...pupil,...settings});
     }
     if(generation!==group.userData.colorVersion)return;
     if(mat.map!==mat.userData.appearanceBase)mat.map?.dispose();mat.map=result===mat.userData.appearanceBase.image?mat.userData.appearanceBase:canvasMap(result);mat.color.set(0xffffff);mat.needsUpdate=true
   })())
 });await Promise.all(jobs);if(generation===group.userData.colorVersion)await updateFaceDecals(group)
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
   await nativeEffectModels(path,anchor);
   for(const layer of detailAssets.fx[path]||[]){
     if(layer.shader){donor.traverse(o=>{if(o.isMesh&&o.material?.emissive)o.userData.colorTrack={frames:layer.shader,life:Math.max(.1,layer.life||1)}});continue}
     let obj;
     if(layer.t){const map=await componentTexture(layer.t),[,r,g,b]=layer.c;const mat=new THREE.SpriteMaterial({map,color:new THREE.Color(r/255,g/255,b/255),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});obj=new THREE.Sprite(mat);obj.scale.setScalar(.7);obj.userData.pulse=layer.life||1}

     if(obj){obj.position.fromArray(layer.pos);anchor.add(obj)}
   }
 }
}
async function prepareWandAction(name){
 if(!name||actions[name])return;
 const key=window.playerMotionCatalog?.keys[avatarSex]?.[name]||window.wandActions?.[avatarSex]?.[name]||window.nativeMotions?.[avatarSex]?.[name];if(!key)return;
 const owner=model,clip=await loadPetAction(owner,key);
 if(owner===model&&clip)actions[name]=mixer.clipAction(clip)
}
id('wandDemo').onclick=async()=>{
 const group=installed.get(101),item=group?.userData.item;if(!item||chosen?.id!==item.id)return;
 try{if(item.salute)await playAvatarAction(item.salute)}catch(error){id('wearState').textContent=error.message;return}if(installed.get(101)!==group)return;
 if(item.attack){const burst=new THREE.Group();burst.position.y=4;group.add(burst);
   await wandEffects({effects:[item.attack]},burst);setTimeout(()=>{burst.removeFromParent();freeRoom(burst)},Math.min(12000,Math.max(1800,...(nativeWandFX[item.attack]||[]).map(l=>(l.life+l.delay)*1000))))}
};
