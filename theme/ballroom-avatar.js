// Each dance partner owns a rig, wardrobe and mixer. Native clips share one stage origin.
const keyBone=name=>name.toLowerCase().replace(/\s+/g,'_');
const ballroomAssets=new Map();
function resource(key){
 if(!key)return Promise.resolve('');
 if(ballroomAssets.has(key))return ballroomAssets.get(key).promise;
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no});
 const entry={promise,resolve};ballroomAssets.set(key,entry);
 const script=document.createElement('script');
 script.src=window.materialResources?.[key]||window.faceRuntime?.resources[key]||'editable/wear/'+key+'.js';
 const finish=error=>{clearTimeout(timer);script.remove();if(error){ballroomAssets.delete(key);reject(error)}};
 const timer=setTimeout(()=>finish(Error('装扮资源读取超时，请重新进入舞厅')),30000);
 script.onload=()=>{finish();if(!entry.received){ballroomAssets.delete(key);reject(Error('装扮资源不完整：'+key))}};
 script.onerror=()=>finish(Error('装扮资源暂时无法读取：'+key));
 document.head.append(script);return promise
}
window.wearResource=(key,value)=>{const entry=ballroomAssets.get(key);if(entry){entry.received=true;entry.resolve(value)}};
async function componentTexture(key){
 const texture=await new THREE.TextureLoader().loadAsync(await resource(key));
 texture.flipY=false;texture.encoding=THREE.sRGBEncoding;return texture
}
async function ballroomWear(item){
 const [raw,deps]=await resource(item.m);
 const urls=new Map(await Promise.all(Object.entries(deps).map(async([uri,key])=>[uri,await resource(key)])));
 const manager=new THREE.LoadingManager();manager.setURLModifier(url=>urls.get(url)||url);
 const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader(manager).parse(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer,'',resolve,reject));
 const materials=new Map();
 gltf.scene.traverse(mesh=>{if(mesh.material)materials.set(mesh.material,gltf.parser.associations.get(mesh.material)?.materials??0)});
 await Promise.all([...materials].map(async([material,index])=>{
  if(!item.t?.[index])return;
  const texture=await componentTexture(item.t[index]);material.map?.dispose();material.map=texture;
  if(item.alphaTest!==undefined)material.alphaTest=item.alphaTest;
  material.needsUpdate=true
 }));return gltf.scene
}
function disposeBallroomObject(root){
 if(!root)return;root.parent?.remove(root);
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
 root.traverse(o=>{
  if(o.geometry)geometries.add(o.geometry);
  for(const m of [o.material].flat().filter(Boolean))materials.add(m);
  for(const t of o.userData.decalMaps||[])textures.add(t);
  if(o.skeleton)skeletons.add(o.skeleton)
 });
 for(const m of materials){for(const value of Object.values(m))if(value?.isTexture)textures.add(value);if(m.userData.appearanceBase)textures.add(m.userData.appearanceBase);m.dispose()}
 for(const g of geometries)g.dispose();for(const t of textures)t.dispose();for(const s of skeletons)s.dispose()
}
function ballroomStored(key,fallback){try{return JSON.parse(localStorage.getItem('hpm.'+key))??fallback}catch{return fallback}}
function ballroomSave(key,value){try{localStorage.setItem('hpm.'+key,JSON.stringify(value))}catch{}}
async function createBallroomAvatar(sex,useSaved=true,options={}){
 const gltf=await new THREE.GLTFLoader().loadAsync('editable/'+sex+'-player.glb');
 const root=gltf.scene,rig=new Map(),base=[];
 // Use only the original rig for track binding; garment donor rigs must not shadow it.
 root.traverse(o=>{if(o.isSkinnedMesh){
  o.frustumCulled=false;
  o.skeleton.bones.forEach((bone,i)=>rig.set(keyBone(bone.name),[bone,o.skeleton.boneInverses[i]]));
  const path=o.name+' '+o.parent.name;
  const slot=path.includes('clothes')?3:path.includes('scarf')?4:/hair/i.test(o.material.map?.name||'')||/_2$/.test(o.name)?1:2;
  base.push([slot,o])
 }});
 // The default dance pair is already fully dressed in the two player GLBs.
 if(options.baseOnly)return {
  sex,root,rig,mixer:new THREE.AnimationMixer(root),clothing:'学院校袍',face:'默认',effects:null,
  setEffectsEnabled(){},
  dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(root);disposeBallroomObject(root)}
 };
 const byId=new Map(wearItems.map(item=>[item.id,item]));
 for(const [slot,color] of ballroomStored('customColors',[]))if(/^#[0-9a-f]{6}$/i.test(color)){
  const id='custom-'+slot+'-'+color.slice(1);byId.set(id,{id,s:slot,color})
 }
 const saved={...(useSaved?ballroomStored('outfit.'+sex,{}):{}),...options.outfit};
 const selected=new Map(Object.entries(saved).map(([slot,id])=>[+slot,byId.get(id)]).filter(([,item])=>item&&(item.sex===undefined||item.sex===3||item.sex===(sex==='male'?1:2))));
 for(const id of options.faceItems||[]){
  const item=byId.get(id);
  if(!item||![2,18,22].includes(item.s)||![sex==='male'?1:2,3].includes(item.sex))throw Error('无法载入角色脸部装扮：'+id);
  selected.set(item.s,item);
 }
 const firstLook=options.firstLook??0;
 if(options.looks){
  // Keep the wizard's face while each coordinated look supplies its own garments and hair.
  for(const slot of [1,3,4,11,16,19,23,24,27])selected.delete(slot);
  selected.set(1,options.looks[firstLook].hair);selected.set(3,options.looks[firstLook].dress)
 }
 if(options.withWand&&!selected.get(101)?.m)selected.set(101,byId.get(options.defaultWand||'10000015'));
 const headStem=sex==='male'?'male_body_01_03.gim':'female_body_02_01.gim';
 const defaultHead=wearItems.find(item=>item.s===2&&item.sex===(sex==='male'?1:2)&&item.m&&item.g.endsWith('/'+headStem));
 const fallbackClothing=options.useDormBase?null:byId.get(options.defaultClothing||(sex==='male'?'10430000':'10430025'));
 const clothing=selected.get(3)?.m?selected.get(3):fallbackClothing;
 const face=selected.get(2)?.m?selected.get(2):defaultHead;
 const installed=new Map();
 function attach(item,donor){
  const group=new THREE.Group();group.name=item.n||'';group.userData.item=item;root.add(group);
  const socket=wearSockets[sex]?.[item.b?.[0]];
  if(socket&&rig.has(socket[0])){
   const [bone,inverse]=rig.get(socket[0]);bone.add(group);
   group.matrix.multiplyMatrices(inverse,new THREE.Matrix4().fromArray(socket[1])).decompose(group.position,group.quaternion,group.scale)
  }else{
   donor.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;
    const bones=[],inverses=[];
    for(const bone of mesh.skeleton.bones){
     let current=bone,pair;while(current&&!pair){pair=rig.get(keyBone(current.name));current=current.parent}
     pair??=rig.get('bip001');bones.push(pair[0]);inverses.push(pair[1].clone())
    }
    mesh.bind(new THREE.Skeleton(bones,inverses),mesh.bindMatrix.clone());mesh.frustumCulled=false
   })
  }
  // Hide donor bones from AnimationMixer's name lookup while retaining their bind data.
  donor.traverse(o=>{if(o.isBone)o.name='wardrobe_'+o.uuid});
  group.add(donor);installed.set(item.s,group);return group
 }
 try{
  const body=clothing && outfitBodies[clothing.g];
  if(clothing){
   const dress=await ballroomWear(clothing);
   if(body)dress.add(await ballroomWear(body));
   attach(clothing,dress)
  }
  const replaceHead=!options.useDormBase || body || [2,15,18,20,21,22,26,28].some(slot=>selected.has(slot));
  let faceGroup;
  if(replaceHead){
   const head=await ballroomWear(face),spec=faceSpec(face),family=face.faceFamily||face.g.split('/').slice(0,-1).join('/');
   head.traverse(o=>{if(o.isMesh){o.userData.faceRole='skin';o.userData.faceShader=spec?.skin||{}}});
   for(const [role,value] of Object.entries(spec?.parts||detailAssets.faces[family]||{})){
    const part=typeof value==='string'?{m:value,t:[]}:value;if(!part.m)continue;
    const component=await ballroomWear(part);
    component.traverse(o=>{if(o.isMesh){o.userData.faceRole=role;o.userData.faceShader=part.shader||{};if(role==='brow'){o.material.transparent=true;o.material.alphaTest=.05;o.material.depthWrite=false}}});
    head.add(component)
   }
   if(face.faceShape){const shape=await resource(face.faceShape);head.traverse(o=>reshapeFace(o,shape))}
   faceGroup=attach(face,head);
  }
  for(const [slot,mesh] of base){
   const replaced = (slot===2 && replaceHead) || (slot===3 && clothing);
   const hideScarf = slot===4 && (!options.useDormBase || selected.get(4)?.empty);
   if(replaced || hideScarf)mesh.visible=false;
   if(slot===2&&replaceHead&&!body){
    const indices=[],geo=mesh.geometry,position=geo.attributes.position;
    if(geo.index)for(let i=0;i<geo.index.count;i+=3){const triangle=[geo.index.getX(i),geo.index.getX(i+1),geo.index.getX(i+2)];if(triangle.every(j=>position.getY(j)<13.85))indices.push(...triangle)}
    if(indices.length){const limbs=new THREE.SkinnedMesh(geo.clone(),mesh.material.clone());limbs.geometry.setIndex(indices);limbs.bind(mesh.skeleton,mesh.bindMatrix.clone());limbs.frustumCulled=false;mesh.parent.add(limbs)}
   }
  }
  for(const slot of [1,4,11,16,23,24,27,...(options.withWand?[101]:[])]){
   const item=selected.get(slot);if(!item?.m)continue;
   attach(item,await ballroomWear(item));for(const [s,mesh] of base)if(s===slot)mesh.visible=false
  }
  const decals=new Map([...selected].filter(([,item])=>item.decal).map(([slot,item])=>[slot,{item}]));
  await applyNativeFaceAppearance(faceGroup,selected,sex,decals);
  const hairColor=options.hairColor??selected.get(19)?.color;
  if(hairColor){const hair=[];if(installed.has(1))installed.get(1).traverse(o=>{if(o.isMesh)hair.push(o)});else for(const [s,o] of base)if(s===1)hair.push(o);
   for(const mesh of hair){const rgb=new THREE.Color(hairColor).toArray().map(n=>n.toFixed(6)).join(',');mesh.material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat hairL=dot(diffuseColor.rgb,vec3(.299,.587,.114));diffuseColor.rgb=vec3('+rgb+')*(.25+1.35*hairL);')};mesh.material.customProgramCacheKey=()=>hairColor;mesh.material.needsUpdate=true}
  }
  let effects=null;if(clothing&&window.OutfitFX?.info(clothing.id))try{effects=await OutfitFX.create(clothing.id);if(effects)root.add(effects)}catch(error){console.warn('服装特效预览不可用',error)}
  const variants=new Map();
  let currentLook=firstLook,effectsEnabled=true,disposed=false;
  async function prepareLook(index){
   if(variants.has(index))return;
   const look=options.looks[index],parts=new THREE.Group();
   try{
    const dress=await ballroomWear(look.dress);parts.add(dress);
    dress.add(await ballroomWear(outfitBodies[look.dress.g]));
    const hair=await ballroomWear(look.hair);parts.add(hair);
    const fx=window.OutfitFX?.info(look.dress.id)?await OutfitFX.create(look.dress.id):null;
    if(fx)parts.add(fx);
    if(disposed)return;
    const variant={dress:attach(look.dress,dress),hair:attach(look.hair,hair),effects:fx,name:look.dress.n};
    if(fx)root.add(fx);
    for(const part of [variant.dress,variant.hair,fx])if(part){
     part.visible=false;options.preparePart?.(part)
    }
    variants.set(index,variant)
   }finally{disposeBallroomObject(parts)}
  }
  if(options.looks){
   variants.set(firstLook,{dress:installed.get(3),hair:installed.get(1),effects,name:clothing.n});
   if(!options.streamLooks)for(let i=0;i<options.looks.length;i++)await prepareLook(i)
  }
  root.updateMatrixWorld(true);
  return {sex,root,rig,mixer:new THREE.AnimationMixer(root),clothing:clothing?.n||'学院校袍',face:face.n,effects,wand:installed.get(101)||null,
   prepareLook,hasLook:index=>variants.has(index),
   retainLooks(current,next){
    for(const [i,look] of variants){
     if(i===currentLook||i===current||i===next)continue;
     for(const part of [look.dress,look.hair,look.effects])disposeBallroomObject(part);
     variants.delete(i)
    }
   },
   setEffectsEnabled(enabled){
    effectsEnabled=enabled;
    if(this.effects)this.effects.visible=enabled
   },
   setLook(index){
    if(!variants.has(index)||currentLook===index)return;
    for(const i of [currentLook,index]){
     const look=variants.get(i);
     look.dress.visible=look.hair.visible=i===index;
     if(look.effects)look.effects.visible=i===index&&effectsEnabled
    }
    currentLook=index;this.effects=variants.get(index).effects;this.clothing=variants.get(index).name
   },
   dispose(){disposed=true;this.mixer.stopAllAction();this.mixer.uncacheRoot(root);disposeBallroomObject(root)}}
 }catch(error){disposeBallroomObject(root);throw error}
}
async function ballroomClip(actor,name){
 const key=playerMotionCatalog.keys[actor.sex]?.[name];if(!key)throw Error('这支舞曲缺少配对动作');
 const [frames,fps,channels]=await loadMotionResource(key),tracks=[];
 for(const [bone,property,raw,packing] of channels){
  if(!actor.root.getObjectByName(bone))continue;
  const values=decodeMotionValues(property,raw,packing),size=property==='quaternion'?4:3;
  const times=Float32Array.from({length:values.length/size},(_,i)=>i/fps);
  const Track=property==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
  tracks.push(new Track(bone+'.'+property,times,values))
 }
 if(!tracks.length)throw Error('舞姿与角色骨骼未能对应');
 return new THREE.AnimationClip(name,(frames-1)/fps,tracks)
}
