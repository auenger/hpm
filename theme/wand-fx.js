function effectFrame(frames,time,fallback){
 if(!frames?.length)return fallback;
 const next=frames.findIndex(f=>f[0]>=time);if(next===0)return frames[0][1];if(next<0)return frames[frames.length-1][1];
 const [at,a]=frames[next-1],[bt,b]=frames[next],f=(time-at)/(bt-at||1);
 return Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*f):a+(b-a)*f
}
function stepNativeEffect(group,dt){
 const state=group.userData.nativeEffect;if(!state)return;
 state.time+=dt;const layer=state.layer,elapsed=state.time-layer.delay;
 group.visible=elapsed>=0&&(layer.loop||elapsed<=layer.life);if(!group.visible)return;
 const progress=layer.loop?(elapsed%layer.life)/layer.life:Math.min(1,elapsed/layer.life);
 const scalar=effectFrame(layer.scale,progress,1);
 group.scale.set(...[0,1,2].map(i=>scalar*effectFrame(layer.axes[i],progress,1)));
 if(layer.rotation){const r=layer.rotation,t=(elapsed/Math.max(.001,r.time))%1,axis=new THREE.Vector3(r.axis[0],-r.axis[1],-r.axis[2]).normalize();if(axis.lengthSq())group.quaternion.setFromAxisAngle(axis,THREE.MathUtils.degToRad(r.start+(r.end-r.start)*t)).multiply(state.baseRotation)}
 for(const mat of state.materials){
  const aliases={color:['a_color','tint_color'],AlphaMtl:['alpha'],brightness:['a_brightness'],tex_scalar_u:['uv_scalar_u','a_scalar_u','a_tex_scale_u'],tex_scalar_v:['uv_scalar_v','a_scalar_v','a_tex_scale_v'],tex_offset_u:['uv_offset_u','a_tex_offset_u'],tex_offset_v:['uv_offset_v','a_tex_offset_v'],tex_speedx:['a_speed_u'],tex_speedy:['a_speed_v','a_tex_speed_v','v_speed']};
  const value=(key,fallback)=>{const name=[key,...(aliases[key]||[])].find(k=>layer.tracks[k]||layer.params[k]!==undefined);return name?effectFrame(layer.tracks[name],progress,layer.params[name]??fallback):fallback};
  const color=value('color',[255,255,255,255]),alpha=value('AlphaMtl',1);
  mat.opacity=THREE.MathUtils.clamp(alpha*(Array.isArray(color)?color[0]/255:1),0,1);
  const brightness=THREE.MathUtils.clamp(value('brightness',1),0,3);
  mat.color.setRGB(...(Array.isArray(color)?color.slice(1,4).map(v=>v/255*brightness):[brightness,brightness,brightness]));
  if(mat.map){mat.map.repeat.set(value('tex_scalar_u',1)||1,value('tex_scalar_v',1)||1);mat.map.offset.set(value('tex_offset_u',0)+elapsed*value('tex_speedx',0),value('tex_offset_v',0)+elapsed*value('tex_speedy',0))}
 }
}
async function nativeEffectModels(path,anchor){
 for(const layer of window.nativeWandFX?.[path]||[]){
  const donor=await readWear({m:layer.m,t:[]}),group=new THREE.Group();group.add(donor);group.position.fromArray(layer.pos);
  if(layer.forward){const forward=new THREE.Vector3(-layer.forward[0],layer.forward[1],layer.forward[2]).normalize();group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),forward)}
  const map=layer.params.Tex0?await componentTexture(layer.params.Tex0):null,materials=[];
  donor.traverse(o=>{
   if(!o.isMesh)return;
   const previous=o.material,texture=map||previous.map;
   if(!texture){o.visible=false;return}
   const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:0,depthWrite:false,depthTest:true,side:THREE.DoubleSide,blending:layer.blend===2?THREE.NormalBlending:THREE.AdditiveBlending,toneMapped:false});
   texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.needsUpdate=true;
   previous.dispose();o.material=material;o.castShadow=false;o.receiveShadow=false;materials.push(material)
  });
  group.userData.nativeEffect={layer,time:0,materials,baseRotation:group.quaternion.clone()};stepNativeEffect(group,0);anchor.add(group)
 }
}

function stepWandGlow(sprite,dt){
 const glow=sprite.userData.wandGlow;
 glow.time+=dt;
 const elapsed=glow.time-glow.delay;
 sprite.visible=elapsed>=0&&(glow.loop||elapsed<glow.life);
 if(!sprite.visible)return;
 const phase=elapsed/glow.life;
 const pulse=.5-.5*Math.cos(2*Math.PI*phase);
 const envelope=glow.loop ? .55+.45*pulse : Math.sin(Math.PI*phase);
 sprite.material.opacity=glow.alpha*envelope;
 sprite.scale.setScalar(.62+.12*pulse);
}
