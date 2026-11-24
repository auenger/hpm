// Native face presets reshape every component before it is attached to the player rig.
function reshapeFace(mesh, shape) {
 if (!mesh.isSkinnedMesh || !shape) return;
 const skeleton=mesh.skeleton, old=skeleton.boneInverses.map(m=>m.clone().invert()), targets=new Map();
 const index=new Map(skeleton.bones.map((b,i)=>[b,i]));
 function target(i){
  if(targets.has(i))return targets.get(i);
  const bone=skeleton.bones[i],raw=shape[bone.name]||shape[keyBone(bone.name)];
  let result=raw?new THREE.Matrix4().fromArray(raw):old[i].clone();
  const p=index.get(bone.parent);
  if(!raw&&p!==undefined)result=target(p).clone().multiply(old[p].clone().invert()).multiply(old[i]);
  targets.set(i,result);return result
 }
 const transforms=old.map((_,i)=>target(i).clone().multiply(skeleton.boneInverses[i]));
 const normalTransforms=transforms.map(m=>new THREE.Matrix3().getNormalMatrix(m));
 const geometry=mesh.geometry.clone(),{position,normal,skinIndex,skinWeight}=geometry.attributes;
 if(!skinIndex||!skinWeight)return;
 const p=new THREE.Vector3(),n=new THREE.Vector3(),sum=new THREE.Vector3(),nsum=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  sum.set(0,0,0);nsum.set(0,0,0);
  for(let j=0;j<4;j++){
   const bone=skinIndex.array[i*4+j],weight=skinWeight.array[i*4+j];if(!weight||!transforms[bone])continue;
   sum.addScaledVector(p.fromBufferAttribute(position,i).applyMatrix4(transforms[bone]),weight);
   if(normal)nsum.addScaledVector(n.fromBufferAttribute(normal,i).applyMatrix3(normalTransforms[bone]),weight)
  }
  position.setXYZ(i,sum.x,sum.y,sum.z);if(normal){nsum.normalize();normal.setXYZ(i,nsum.x,nsum.y,nsum.z)}
 }
 mesh.geometry=geometry;mesh.morphTargetInfluences?.fill(0);geometry.computeBoundingBox();geometry.computeBoundingSphere()
}
const nativeImageCache=new Map();
const nativeMaskCache=new Map();
async function nativeMask(key){
 if(!nativeMaskCache.has(key))nativeMaskCache.set(key,resource(key).then(value=>({...value,data:Uint8Array.from(atob(value.rgba),v=>v.charCodeAt(0))})));
 return nativeMaskCache.get(key)
}
async function nativeImage(key){
 if(!key)return null;
 if(!nativeImageCache.has(key))nativeImageCache.set(key,componentTexture(key).then(t=>{const image=t.image;t.dispose();return image}).catch(e=>{nativeImageCache.delete(key);throw e}));
 return nativeImageCache.get(key)
}
function imagePixels(image,width=image.width,height=image.height){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,width,height);
 return {canvas,ctx,pixels:ctx.getImageData(0,0,width,height)}
}
function srgbLinear(x){return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}
function linearSrgb(x){return x<=.0031308?x*12.92:1.055*Math.max(0,x)**(1/2.4)-.055}
function nativeBlend(base,color,kind){return kind===0?(color<.5?2*base*color:1-2*(1-base)*(1-color)):base*color}
function nativeGradient(settings,channel,u,v){
 const prefix='Tint'+channel,color=settings['TintColor'+channel],type=settings[prefix+'GradientType'];if(!color)return null;
 if(!type)return color;
 const angle=(settings[prefix+'GradientDirection']||0)*Math.PI/180;
 const distance=type===1?((u-.5)*Math.cos(angle)-(v-.5)*Math.sin(angle))*.5+.5:Math.hypot(u-.5-(settings[prefix+'GradientOffsetX']||0),v-.5-(settings[prefix+'GradientOffsetY']||0));
 const start=settings[prefix+'GradientRange']||0,soft=settings[prefix+'GradientSoft']||0;
 let f=soft?THREE.MathUtils.clamp((distance-start)/soft,0,1):Number(distance>=start);f=f*f*(3-2*f);
 const end=settings[prefix+'GradientColor']||color;return color.map((c,i)=>c+(end[i]-c)*f)
}
function tintNativeImage(base,mask,settings){
 const {canvas,ctx,pixels}=imagePixels(base),data=pixels.data;
 const raw=mask.data,channels=raw||imagePixels(mask,canvas.width,canvas.height).pixels.data;
 for(let i=0;i<data.length;i+=4){
  const rgb=[0,1,2].map(j=>srgbLinear(data[i+j]/255)),u=(i/4%canvas.width)/canvas.width,v=Math.floor(i/4/canvas.width)/canvas.height;
  for(let k=0;k<4;k++){
   const channel='RGBA'[k];if(settings['COLORATION_'+channel]===false)continue;
   const at=raw?(Math.min(mask.height-1,Math.floor(v*mask.height))*mask.width+Math.min(mask.width-1,Math.floor(u*mask.width)))*4:i;
   const color=nativeGradient(settings,channel,u,v),weight=channels[at+k]/255;if(!color||!weight)continue;
   for(let j=0;j<3;j++)rgb[j]+=(nativeBlend(rgb[j],color[j],settings['Tint'+channel+'BlendType']||0)-rgb[j])*weight
  }
  for(let j=0;j<3;j++)data[i+j]=255*linearSrgb(rgb[j]*(settings.AlbedoBrightness??1))
 }
 ctx.putImageData(pixels,0,0);return canvas
}
function canvasMap(image){const t=new THREE.CanvasTexture(image);t.flipY=false;t.encoding=THREE.sRGBEncoding;return t}
function choiceTint(slot,choices=appearanceChoices){
 const choice=choices.get(slot);if(!choice)return null;
 const native=window.faceRuntime?.makeup[choice.id]?.tint;if(native)return native;
 if(!choice.color)return null;
 const color=new THREE.Color(choice.color).convertSRGBToLinear().toArray();
 return slot===26?{TintColorA:color,TintABlendType:0}:{TintColorR:color,TintColorG:color.map(v=>Math.min(1,v*1.5)),TintColorB:color.map(v=>v*.35)}
}
function faceSpec(item){return window.faceRuntime?.faces[item?.faceFamily||item?.g?.split('/').slice(0,-1).join('/')]}
function nativeDecal(item,face,sexName=avatarSex){
 const spec=window.faceRuntime?.makeup[item.id],family=faceSpec(face);
 if(spec?.type==='eye_shadow')return {key:item.decal,uv:family?.eyeShadowUV||item.uv,brightness:spec.brightness||1,blend:true};
 const tables=window.faceRuntime?.decalTables;
 const number=Number((face?.faceFamily||face?.g?.split('/').slice(-2,-1)[0]||'').split('_').pop());
 const sex=sexName==='male'?1:2;
 const row=spec?.type==='face_decal_to_blush'?(tables?.face_decal_to_blush[String(spec.mp*100000+sex*100+(number===2?2:1))]||tables?.face_decal_to_blush[String(spec.mp)]):tables?.old_face_decal_to_blush[String(spec?.mp)];
 if(row?.key)return row;
 return {key:item.decal,uv:item.uv,brightness:spec?.brightness||1,blend:true}
}
// Decals stay separate from the skin texture, so mirrored UVs can still select one cheek.
async function updateFaceDecals(head,selectedDecals=decals,sexName=avatarSex){
 const version=(head.userData.decalVersion||0)+1;head.userData.decalVersion=version;
 const layers=await Promise.all([...selectedDecals].sort(([a],[b])=>b-a).map(async([,{item}])=>{
  const spec=nativeDecal(item,head.userData.item,sexName);if(!spec?.key||!spec.uv)return null;
  return {...spec,map:canvasMap(await nativeImage(spec.key))}
 }));
 const valid=layers.filter(Boolean);
 if(head.userData.decalVersion!==version){valid.forEach(l=>l.map.dispose());return}
 head.userData.decalMaps?.forEach(t=>t.dispose());head.userData.decalMaps=valid.map(l=>l.map);
 head.traverse(o=>{
  if(o.userData.faceRole!=='skin')return;
  const m=o.material;
  m.onBeforeCompile=shader=>{
   shader.vertexShader='varying float faceSide;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfaceSide=position.x;');
   let declarations='varying float faceSide;\n',paint='';
   valid.forEach((l,i)=>{
    const [x,y,w,ratio]=l.uv,h=w*ratio;
    shader.uniforms['faceDecal'+i]={value:l.map};shader.uniforms['faceRect'+i]={value:new THREE.Vector4(x-w/2,y-h/2,w,h)};
    declarations+='uniform sampler2D faceDecal'+i+';uniform vec4 faceRect'+i+';\n';
    paint+=`\n{vec2 duv=(vUv-faceRect${i}.xy)/faceRect${i}.zw;float keep=step(0.,duv.x)*step(duv.x,1.)*step(0.,duv.y)*step(duv.y,1.);`;
    if(l.left)paint+='keep*=step(faceSide,0.);';if(l.right)paint+='keep*=step(0.,faceSide);';
    paint+=`vec4 decal=sRGBToLinear(texture2D(faceDecal${i},duv));decal.rgb*=${Number(l.brightness||1).toFixed(4)};diffuseColor.rgb=mix(diffuseColor.rgb,${l.blend===false?'diffuseColor.rgb*':''}decal.rgb,decal.a*keep);}`
   });
   shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>'+paint)
  };
  m.customProgramCacheKey=()=>JSON.stringify(valid.map(({uv,brightness,left,right,blend})=>({uv,brightness,left,right,blend})));m.needsUpdate=true
 })
}

// Shared by the dressing mirror and independently dressed ballroom partners.
async function applyNativeFaceAppearance(group,choices,sex,selectedDecals){
 if(!group)return;const generation=(group.userData.colorVersion||0)+1;group.userData.colorVersion=generation;
 const pupil=window.faceRuntime?.makeup[choices.get(22)?.id]?.mask;
 const jobs=[];
 group.traverse(o=>{
   const role=o.userData.faceRole;if(!role)return;
   const mat=o.material,native=o.userData.faceShader||{};mat.userData.appearanceBase??=mat.map;
   jobs.push((async()=>{
     // Some native heads have no Tex0: their diffuse skin is BaseFaceColorTintMap.
     if(!mat.userData.appearanceBase){
       const key=role==='skin'?native.BaseFaceColorTintMap:native.Tex0;
       if(key){const texture=await componentTexture(key);if(generation!==group.userData.colorVersion){texture.dispose();return}mat.map=texture;mat.userData.appearanceBase=texture}
     }
     const settings=role==='brow'?choiceTint(26,choices):(choiceTint(18,choices)||(pupil?faceRuntime.makeup[sex==='female'?'10542001':'10541001']?.tint:null));
     let base=mat.userData.appearanceBase?.image,result=base;if(!base)return;
     if(role==='skin'){
       const skin=window.faceRuntime?.makeup[choices.get(21)?.id]?.skin;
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
 });await Promise.all(jobs);if(generation===group.userData.colorVersion)await updateFaceDecals(group,selectedDecals,sex)
}
